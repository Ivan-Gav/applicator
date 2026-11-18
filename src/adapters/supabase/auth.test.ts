import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationStatus, PasswordSignInStatus } from "@/domain/user/model";
import { authenticate, signInWithPassword } from "./auth";
import { supabaseErrorCode } from "./auth.constants";
import {
  fakeAnonKey,
  fakeSupabaseUrl,
  issuedSession,
  requestWith,
  requestWithSession,
  sessionCookie,
  supabaseUser,
  tokenEndpoint,
  userEndpoint,
} from "./proxy-session.fixtures";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

// The request's own cookie jar stands in for the one Next.js hands a route.
function withCookiesOf(request: NextRequest) {
  vi.mocked(cookies).mockResolvedValue(
    request.cookies as unknown as Awaited<ReturnType<typeof cookies>>,
  );
}

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", fakeSupabaseUrl);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", fakeAnonKey);
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

describe("authenticate", () => {
  it("reports signed out without asking Supabase when there is no session", async () => {
    withCookiesOf(requestWith());

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("returns the user Supabase vouches for", async () => {
    server.use(http.get(userEndpoint, () => HttpResponse.json(supabaseUser)));
    withCookiesOf(requestWithSession(3600));

    expect(await authenticate()).toEqual({
      status: AuthenticationStatus.SignedIn,
      user: {
        id: supabaseUser.id,
        email: supabaseUser.email,
        createdAt: new Date(supabaseUser.created_at),
        readOnly: false,
      },
    });
  });

  it("reports signed out when Supabase rejects the token", async () => {
    server.use(
      http.get(userEndpoint, () =>
        HttpResponse.json({ code: 403, error_code: supabaseErrorCode.badJwt }, { status: 403 }),
      ),
    );
    withCookiesOf(requestWithSession(3600));

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("reports unavailable, not signed out, when Supabase cannot be reached", async () => {
    server.use(http.get(userEndpoint, () => HttpResponse.error()));
    withCookiesOf(requestWithSession(3600));

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.Unavailable });
  });
});

describe("signInWithPassword", () => {
  const email = "demo@example.test";
  const password = "demo-password";

  it("stores the session Supabase issues", async () => {
    let sent: unknown;
    server.use(
      http.post(tokenEndpoint, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...issuedSession(), user: supabaseUser });
      }),
    );
    const request = requestWith();
    withCookiesOf(request);

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.SignedIn);
    expect(sent).toMatchObject({ email, password });
    expect(request.cookies.get(sessionCookie)).toBeDefined();
  });

  it("reports refused credentials, storing no session", async () => {
    server.use(
      http.post(tokenEndpoint, () =>
        HttpResponse.json(
          { code: 400, error_code: supabaseErrorCode.invalidCredentials },
          { status: 400 },
        ),
      ),
    );
    const request = requestWith();
    withCookiesOf(request);

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.Refused);
    expect(request.cookies.get(sessionCookie)).toBeUndefined();
  });

  it("reports unavailable when Supabase cannot be reached", async () => {
    server.use(http.post(tokenEndpoint, () => HttpResponse.error()));
    withCookiesOf(requestWith());

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.Unavailable);
  });
});
