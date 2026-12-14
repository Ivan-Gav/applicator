import {
  type AuthError,
  type AuthOAuthAuthorizationDetailsResponse,
  type AuthOAuthConsentResponse,
  isAuthRetryableFetchError,
  type User as SupabaseUser,
} from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  type Authentication,
  AuthenticationStatus,
  type AuthorizationLookup,
  AuthorizationLookupStatus,
  ConsentDecision,
  ConsentFailure,
  MagicLinkRequestStatus,
  type MagicLinkRequestOutcome,
  PasswordSignInStatus,
  SignInFailureReason,
} from "@/domain/user/model";
import {
  AUTH_COOKIE_PREFIX,
  callbackParam,
  OAUTH_AUTHORIZATION_ID_PARAM,
  oauthAuthorizationIdPattern,
  supabaseErrorCode,
  userMetadataKey,
} from "./auth.constants";
import { createSupabaseServerClient } from "./client";
import { toUser } from "./user.mapper";

export type SignInCompletion = { isOk: true } | { isOk: false; reason: SignInFailureReason };

const succeeded: SignInCompletion = { isOk: true };

function toFailedCompletion(reason: SignInFailureReason): SignInCompletion {
  return { isOk: false, reason };
}

// over_email_send_rate_limit has two causes, told apart only by the message.
// A wait for one address: "For security purposes, you can only request this
// after 42 seconds." The project's hourly email quota: "Email rate limit exceeded".
const addressWaitPattern = /only request this after \d+ seconds?/;

// Supabase issues auth codes as UUIDs. Anything else is refused before it
// costs a round trip.
const authCodePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function sendMagicLink(
  email: string,
  callbackUrl: string,
): Promise<MagicLinkRequestOutcome> {
  const supabase = await createSupabaseServerClient();
  let error: AuthError | null;
  try {
    ({ error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callbackUrl },
    }));
  } catch (thrown) {
    console.error("Requesting a sign-in link failed:", thrown);
    return { status: MagicLinkRequestStatus.Unavailable };
  }

  if (!error) {
    return { status: MagicLinkRequestStatus.Accepted };
  }
  switch (error.code) {
    // No account for the address, and sign-ups are closed.
    case supabaseErrorCode.signupDisabled:
      return { status: MagicLinkRequestStatus.Accepted };
    // Only an address with an account is ever sent mail, so only it can hit
    // either limit; reporting them would tell that the account exists.
    case supabaseErrorCode.overEmailSendRateLimit:
      if (!addressWaitPattern.test(error.message)) {
        console.error(`Supabase sends no more email for now: ${error.message}`);
      }
      return { status: MagicLinkRequestStatus.Accepted };
    // Counts requests from one IP address, whatever the email address.
    case supabaseErrorCode.overRequestRateLimit:
      return { status: MagicLinkRequestStatus.RateLimited };
    case supabaseErrorCode.emailAddressInvalid:
    case supabaseErrorCode.validationFailed:
      return { status: MagicLinkRequestStatus.InvalidEmail };
    default:
      // Without the address: the log must not tell which addresses were tried.
      console.error(
        `Supabase refused a sign-in link: ${error.status ?? "no status"} ${error.code ?? "no code"}: ${error.message}`,
      );
      return { status: MagicLinkRequestStatus.Unavailable };
  }
}

/** Signs in with an address and password, writing the session cookies. */
export async function signInWithPassword(
  email: string,
  password: string,
): Promise<PasswordSignInStatus> {
  const supabase = await createSupabaseServerClient();
  let error: AuthError | null;
  try {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch {
    return PasswordSignInStatus.Unavailable;
  }
  if (!error) {
    return PasswordSignInStatus.SignedIn;
  }
  return error.code === supabaseErrorCode.invalidCredentials
    ? PasswordSignInStatus.Refused
    : PasswordSignInStatus.Unavailable;
}

function toFailureReason(error: AuthError): SignInFailureReason {
  if (isAuthRetryableFetchError(error)) {
    return SignInFailureReason.Unavailable;
  }
  switch (error.code) {
    case supabaseErrorCode.pkceCodeVerifierNotFound:
      return SignInFailureReason.VerifierMissing;
    case supabaseErrorCode.otpExpired:
    case supabaseErrorCode.flowStateExpired:
      return SignInFailureReason.LinkExpired;
    default:
      return SignInFailureReason.LinkInvalid;
  }
}

/** PKCE: the link from the email carries a code; the verifier is in our cookie. */
async function exchangeCodeForSession(code: string): Promise<SignInCompletion> {
  const supabase = await createSupabaseServerClient();
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? toFailedCompletion(toFailureReason(error)) : succeeded;
  } catch {
    return toFailedCompletion(SignInFailureReason.Unavailable);
  }
}

/** Needs no verifier cookie, so it also accepts links minted by the admin API (E2E). */
async function verifyMagicLinkToken(tokenHash: string): Promise<SignInCompletion> {
  const supabase = await createSupabaseServerClient();
  try {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    return error ? toFailedCompletion(toFailureReason(error)) : succeeded;
  } catch {
    return toFailedCompletion(SignInFailureReason.Unavailable);
  }
}

export async function completeSignInFromCallback(
  params: URLSearchParams,
): Promise<SignInCompletion> {
  // Supabase redirected with an error instead of a code: the link expired,
  // was used already (mail scanners open links on delivery) or was
  // superseded by a newer one.
  if (params.has(callbackParam.error)) {
    return toFailedCompletion(
      params.get(callbackParam.errorCode) === supabaseErrorCode.otpExpired
        ? SignInFailureReason.LinkExpired
        : SignInFailureReason.LinkInvalid,
    );
  }

  const code = params.get(callbackParam.code);
  if (code !== null) {
    return authCodePattern.test(code)
      ? exchangeCodeForSession(code)
      : toFailedCompletion(SignInFailureReason.LinkInvalid);
  }

  const tokenHash = params.get(callbackParam.tokenHash);
  if (tokenHash !== null) {
    return verifyMagicLinkToken(tokenHash);
  }

  return toFailedCompletion(SignInFailureReason.LinkInvalid);
}

const signedOut: Authentication = { status: AuthenticationStatus.SignedOut };
const unavailable: Authentication = { status: AuthenticationStatus.Unavailable };

/** The signed-in user, verified with Supabase. */
export async function authenticate(): Promise<Authentication> {
  const supabase = await createSupabaseServerClient();
  let data: { user: SupabaseUser | null };
  let error: AuthError | null;
  try {
    ({ data, error } = await supabase.auth.getUser());
  } catch {
    return unavailable;
  }

  if (error) {
    return isAuthRetryableFetchError(error) ? unavailable : signedOut;
  }
  return data.user ? { status: AuthenticationStatus.SignedIn, user: toUser(data.user) } : signedOut;
}

export async function signOutCurrentSession(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  try {
    // The default scope "global" would sign out every device.
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Supabase unreachable: the cookies are removed below regardless.
  }

  const cookieStore = await cookies();
  for (const { name } of cookieStore.getAll()) {
    if (name.startsWith(AUTH_COOKIE_PREFIX)) {
      cookieStore.delete(name);
    }
  }
}

/** Saves the zone in the user's own metadata; false when Supabase did not store it. */
export async function saveUserTimeZone(timeZone: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  try {
    const { error } = await supabase.auth.updateUser({
      data: { [userMetadataKey.timeZone]: timeZone },
    });
    return !error;
  } catch {
    return false;
  }
}

/** The consent request a page was opened for, or null when its parameter names none. */
export function readAuthorizationId(
  params: Record<string, string | string[] | undefined>,
): string | null {
  const value = params[OAUTH_AUTHORIZATION_ID_PARAM];
  // The SDK puts the id into a URL path unescaped.
  return typeof value === "string" && oauthAuthorizationIdPattern.test(value) ? value : null;
}

/** What the OAuth server asks the signed-in user to decide on. */
export async function lookUpAuthorization(authorizationId: string): Promise<AuthorizationLookup> {
  if (!oauthAuthorizationIdPattern.test(authorizationId)) {
    return { status: AuthorizationLookupStatus.Unknown };
  }
  const supabase = await createSupabaseServerClient();
  let result: AuthOAuthAuthorizationDetailsResponse;
  try {
    result = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  } catch {
    return { status: AuthorizationLookupStatus.Unavailable };
  }
  if (result.error) {
    return isAuthRetryableFetchError(result.error)
      ? { status: AuthorizationLookupStatus.Unavailable }
      : { status: AuthorizationLookupStatus.Unknown };
  }
  const details = result.data;
  if (!("authorization_id" in details)) {
    return { status: AuthorizationLookupStatus.Decided, redirectUrl: details.redirect_url };
  }
  return {
    status: AuthorizationLookupStatus.Pending,
    request: {
      id: details.authorization_id,
      clientName: details.client.name,
      redirectUri: details.redirect_uri,
    },
  };
}

export type ConsentOutcome =
  | { isOk: true; redirectUrl: string }
  | { isOk: false; reason: ConsentFailure };

/** Records the user's decision; the browser goes on to the returned address. */
export async function decideAuthorization(
  authorizationId: string,
  decision: ConsentDecision,
): Promise<ConsentOutcome> {
  if (!oauthAuthorizationIdPattern.test(authorizationId)) {
    return { isOk: false, reason: ConsentFailure.Unknown };
  }
  const supabase = await createSupabaseServerClient();
  const options = { skipBrowserRedirect: true };
  let result: AuthOAuthConsentResponse;
  try {
    result =
      decision === ConsentDecision.Allow
        ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
        : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
  } catch {
    return { isOk: false, reason: ConsentFailure.Unavailable };
  }
  if (result.error) {
    return {
      isOk: false,
      reason: isAuthRetryableFetchError(result.error)
        ? ConsentFailure.Unavailable
        : ConsentFailure.Unknown,
    };
  }
  return { isOk: true, redirectUrl: result.data.redirect_url };
}
