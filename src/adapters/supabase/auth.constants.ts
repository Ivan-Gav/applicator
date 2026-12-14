// Values defined by Supabase, not by this app. Kept free of runtime imports so
// the E2E helpers can use them without loading Next.js server modules.

// @supabase/ssr names its cookies `sb-...`
export const AUTH_COOKIE_PREFIX = "sb-";
const SESSION_COOKIE_SUFFIX = "-auth-token";
// Marks a session cookie value as base64url-encoded JSON.
export const SESSION_COOKIE_ENCODING_PREFIX = "base64-";

/** The session cookie name @supabase/ssr derives from the project URL. */
export function buildSessionCookieName(supabaseUrl: string): string {
  const projectLabel = new URL(supabaseUrl).hostname.split(".")[0];
  return `${AUTH_COOKIE_PREFIX}${projectLabel}${SESSION_COOKIE_SUFFIX}`;
}

export const AUTH_OTP_PATH = "/auth/v1/otp";
export const AUTH_TOKEN_PATH = "/auth/v1/token";
export const AUTH_USER_PATH = "/auth/v1/user";

// Query parameters Supabase appends when it redirects to the magic link callback.
export const callbackParam = {
  code: "code",
  tokenHash: "token_hash",
  error: "error",
  errorCode: "error_code",
  errorDescription: "error_description",
} as const;

// https://supabase.com/docs/guides/auth/debugging/error-codes
export const supabaseErrorCode = {
  overEmailSendRateLimit: "over_email_send_rate_limit",
  overRequestRateLimit: "over_request_rate_limit",
  emailAddressInvalid: "email_address_invalid",
  validationFailed: "validation_failed",
  pkceCodeVerifierNotFound: "pkce_code_verifier_not_found",
  otpExpired: "otp_expired",
  flowStateExpired: "flow_state_expired",
  flowStateNotFound: "flow_state_not_found",
  refreshTokenNotFound: "refresh_token_not_found",
  badJwt: "bad_jwt",
  emailExists: "email_exists",
  signupDisabled: "signup_disabled",
  invalidCredentials: "invalid_credentials",
} as const;

// Keys this app sets in a user's app_metadata, which only the service role can
// write. request_is_read_only() in the migrations reads the same key.
export const appMetadataKey = {
  readOnly: "read_only",
} as const;

// Keys this app sets in a user's user_metadata, which the user may write.
export const userMetadataKey = {
  timeZone: "time_zone",
} as const;

export const AUTH_BASE_PATH = "/auth/v1";

// The OAuth server's consent request: the query parameter Supabase sends the
// browser to the consent page with, and the shape of its value.
export const OAUTH_AUTHORIZATION_ID_PARAM = "authorization_id";
export const oauthAuthorizationIdPattern = /^[A-Za-z0-9_-]{1,128}$/;
