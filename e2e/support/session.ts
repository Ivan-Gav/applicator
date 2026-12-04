import type { BrowserContext } from "@playwright/test";
import {
  SESSION_COOKIE_ENCODING_PREFIX,
  buildSessionCookieName,
} from "@/adapters/supabase/auth.constants";

const base64url = (value: string) => Buffer.from(value, "utf8").toString("base64url");

/**
 * Plants a session cookie Supabase never issued: shaped like a real one, with
 * a forged signature and a refresh token Supabase does not know. With a
 * future expiry the proxy passes it on untouched, since it never verifies a
 * token; with a past one the proxy tries to refresh it and Supabase refuses.
 */
export async function plantForgedSession(
  context: BrowserContext,
  baseURL: string | undefined,
  expiresInSeconds: number,
): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const forgedToken = `${base64url('{"alg":"HS256","typ":"JWT"}')}.${base64url(
    JSON.stringify({ sub: "00000000-0000-4000-8000-000000000000", role: "authenticated", exp }),
  )}.forged-signature`;
  const session = { access_token: forgedToken, refresh_token: "forged", expires_at: exp };

  await context.addCookies([
    {
      name: getSessionCookieName(),
      value: `${SESSION_COOKIE_ENCODING_PREFIX}${base64url(JSON.stringify(session))}`,
      url: baseURL ?? "http://localhost:3000",
    },
  ]);
}

/**
 * The id of the user a session cookie holds. A cookie too long for the browser
 * arrives in numbered parts ("….0", "….1").
 */
export function readSessionUserId(cookies: readonly { name: string; value: string }[]): string {
  const cookieName = getSessionCookieName();
  const value = cookies
    .filter(({ name }) => name === cookieName || name.startsWith(`${cookieName}.`))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((cookie) => cookie.value)
    .join("");
  if (!value.startsWith(SESSION_COOKIE_ENCODING_PREFIX)) {
    throw new Error("There is no session cookie; is the session stored?");
  }
  const json = Buffer.from(value.slice(SESSION_COOKIE_ENCODING_PREFIX.length), "base64url");
  const session = JSON.parse(json.toString("utf8")) as { user: { id: string } };
  return session.user.id;
}

export function getSessionCookieName(): string {
  return buildSessionCookieName(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
}
