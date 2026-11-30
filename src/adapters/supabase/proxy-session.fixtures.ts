// Test support for code that reads the session: Supabase Auth endpoints faked
// with MSW, and session cookies shaped the way @supabase/ssr writes them.
// Lives here because only this directory may import @supabase/ssr.
import { stringFromBase64URL, stringToBase64URL } from "@supabase/ssr";
import { HttpResponse, http } from "msw";
import { NextRequest } from "next/server";
import { routes } from "@/app/routes";
import {
  AUTH_TOKEN_PATH,
  AUTH_USER_PATH,
  SESSION_COOKIE_ENCODING_PREFIX,
  buildSessionCookieName,
  supabaseErrorCode,
} from "./auth.constants";

// Never contacted: MSW answers every request, and fails the test on any other.
export const FAKE_SUPABASE_URL = "http://127.0.0.1:54321";
export const FAKE_ANON_KEY = "anon-key";
const APP_ORIGIN = "http://localhost:3000";

export const SESSION_COOKIE_NAME = buildSessionCookieName(FAKE_SUPABASE_URL);
export const TOKEN_ENDPOINT = new URL(AUTH_TOKEN_PATH, FAKE_SUPABASE_URL).href;
export const USER_ENDPOINT = new URL(AUTH_USER_PATH, FAKE_SUPABASE_URL).href;

const user = { id: "00000000-0000-4000-8000-000000000000", aud: "authenticated" };

/** What GET /auth/v1/user returns for a valid access token. */
export const supabaseUser = {
  ...user,
  email: "ivan@example.test",
  created_at: "2026-09-01T08:30:00.000Z",
  app_metadata: {},
  user_metadata: {},
};
export const storedTokens = { accessToken: "stored-access", refreshToken: "stored-refresh" };
export const rotatedTokens = { accessToken: "rotated-access", refreshToken: "rotated-refresh" };

function session(tokens: typeof storedTokens, secondsLeft: number) {
  return {
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken,
    token_type: "bearer",
    expires_in: secondsLeft,
    expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
    user,
  };
}

export function buildRequest(
  cookies: Record<string, string> = {},
  headers: Record<string, string> = {},
): NextRequest {
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return new NextRequest(new URL(routes.applications, APP_ORIGIN), {
    headers: { ...headers, cookie },
  });
}

/** Session cookies whose access token expires in `secondsLeft` (negative: already expired). */
export function buildSessionCookies(secondsLeft: number): Record<string, string> {
  const value = JSON.stringify(session(storedTokens, secondsLeft));
  return { [SESSION_COOKIE_NAME]: `${SESSION_COOKIE_ENCODING_PREFIX}${stringToBase64URL(value)}` };
}

/** A request whose access token expires in `secondsLeft` (negative: already expired). */
export function buildRequestWithSession(
  secondsLeft: number,
  headers: Record<string, string> = {},
): NextRequest {
  return buildRequest(buildSessionCookies(secondsLeft), headers);
}

/** The access token inside a session cookie value, or undefined when there is none. */
export function readAccessToken(cookieValue: string | undefined): string | undefined {
  if (!cookieValue) {
    return undefined;
  }
  const decoded: unknown = JSON.parse(
    stringFromBase64URL(cookieValue.slice(SESSION_COOKIE_ENCODING_PREFIX.length)),
  );
  // The session cookie stores Supabase's own payload.
  // eslint-disable-next-line @typescript-eslint/naming-convention
  return (decoded as { access_token: string }).access_token;
}

/** MSW handlers for the refresh request, each reporting its calls to `onCall`. */
export const tokenRefresh = {
  succeeds: (onCall: () => void) =>
    http.post(TOKEN_ENDPOINT, () => {
      onCall();
      return HttpResponse.json(session(rotatedTokens, 3600));
    }),
  isRejected: (onCall: () => void) =>
    http.post(TOKEN_ENDPOINT, () => {
      onCall();
      return HttpResponse.json(
        { code: 400, error_code: supabaseErrorCode.refreshTokenNotFound },
        { status: 400 },
      );
    }),
  cannotConnect: (onCall: () => void) =>
    http.post(TOKEN_ENDPOINT, () => {
      onCall();
      return HttpResponse.error();
    }),
};

/** What POST /auth/v1/token returns when it issues a session. */
export function buildIssuedSession() {
  return session(storedTokens, 3600);
}
