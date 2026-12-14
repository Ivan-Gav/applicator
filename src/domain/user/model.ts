export type User = {
  id: string;
  email: string;
  // May read its data and change none of it, as the demo account.
  isReadOnly: boolean;
  /** The IANA zone the user's browser last reported; null until one has. */
  timeZone: string | null;
};

// The values travel in the sign-in URL: stable identifiers, not display text.
export const SignInFailureReason = {
  LinkExpired: "link_expired",
  LinkInvalid: "link_invalid",
  VerifierMissing: "verifier_missing",
  SessionExpired: "session_expired",
  Unavailable: "unavailable",
} as const;
export type SignInFailureReason = (typeof SignInFailureReason)[keyof typeof SignInFailureReason];

export const signInFailureReasons: readonly SignInFailureReason[] =
  Object.values(SignInFailureReason);

export function isSignInFailureReason(value: unknown): value is SignInFailureReason {
  return typeof value === "string" && (signInFailureReasons as readonly string[]).includes(value);
}

// What the proxy finds on a request. Expired: renewal was refused.
// Unavailable: renewal could not be attempted; the session may still be valid.
export const SessionState = {
  Active: "active",
  Missing: "missing",
  Expired: "expired",
  Unavailable: "unavailable",
} as const;
export type SessionState = (typeof SessionState)[keyof typeof SessionState];

// Unavailable is not SignedOut: the session may still be valid.
export const AuthenticationStatus = {
  SignedIn: "signed_in",
  SignedOut: "signed_out",
  Unavailable: "unavailable",
} as const;

export type Authentication =
  | { status: typeof AuthenticationStatus.SignedIn; user: User }
  | { status: typeof AuthenticationStatus.SignedOut }
  | { status: typeof AuthenticationStatus.Unavailable };

export const MagicLinkRequestStatus = {
  // A link goes out if the address has an account, or if sign-ups are open.
  // An address refused because sign-ups are closed is Accepted too, so the
  // outcome never tells which addresses have accounts.
  Accepted: "accepted",
  InvalidEmail: "invalid_email",
  RateLimited: "rate_limited",
  Unavailable: "unavailable",
} as const;

export type MagicLinkRequestOutcome =
  | { status: typeof MagicLinkRequestStatus.Accepted }
  | { status: typeof MagicLinkRequestStatus.InvalidEmail }
  | { status: typeof MagicLinkRequestStatus.RateLimited }
  | { status: typeof MagicLinkRequestStatus.Unavailable };

export const PasswordSignInStatus = {
  SignedIn: "signed_in",
  // The address and password do not name an account.
  Refused: "refused",
  Unavailable: "unavailable",
} as const;
export type PasswordSignInStatus = (typeof PasswordSignInStatus)[keyof typeof PasswordSignInStatus];

// Why the demo account could not be entered.
export const DemoEntryFailure = {
  // Its credentials are not configured on this deployment.
  NotConfigured: "not_configured",
  // Supabase refused its credentials.
  Refused: "refused",
  Unavailable: "unavailable",
} as const;
export type DemoEntryFailure = (typeof DemoEntryFailure)[keyof typeof DemoEntryFailure];

/** A program asking, through the OAuth server, to act as the signed-in user. */
export type ClientAuthorizationRequest = {
  id: string;
  clientName: string;
  /** Where the user's browser goes once they have decided. */
  redirectUri: string;
};

// What a consent request turned out to be. Decided: the user has allowed this
// program before, and the browser goes on at once.
export const AuthorizationLookupStatus = {
  Pending: "pending",
  Decided: "decided",
  Unknown: "unknown",
  Unavailable: "unavailable",
} as const;

export type AuthorizationLookup =
  | { status: typeof AuthorizationLookupStatus.Pending; request: ClientAuthorizationRequest }
  | { status: typeof AuthorizationLookupStatus.Decided; redirectUrl: string }
  | { status: typeof AuthorizationLookupStatus.Unknown }
  | { status: typeof AuthorizationLookupStatus.Unavailable };

export const ConsentDecision = {
  Allow: "allow",
  Deny: "deny",
} as const;
export type ConsentDecision = (typeof ConsentDecision)[keyof typeof ConsentDecision];

export function isConsentDecision(value: unknown): value is ConsentDecision {
  return value === ConsentDecision.Allow || value === ConsentDecision.Deny;
}

// Why a consent decision was not recorded.
export const ConsentFailure = {
  // The request expired or was decided already.
  Unknown: "unknown",
  Unavailable: "unavailable",
} as const;
export type ConsentFailure = (typeof ConsentFailure)[keyof typeof ConsentFailure];
