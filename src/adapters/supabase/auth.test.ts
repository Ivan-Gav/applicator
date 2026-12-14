import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthenticationStatus,
  AuthorizationLookupStatus,
  ConsentDecision,
  ConsentFailure,
  MagicLinkRequestStatus,
  PasswordSignInStatus,
} from "@/domain/user/model";
import {
  authenticate,
  readAuthorizationId,
  decideAuthorization,
  lookUpAuthorization,
  saveUserTimeZone,
  sendMagicLink,
  signInWithPassword,
} from "./auth";
import {
  AUTH_BASE_PATH,
  AUTH_OTP_PATH,
  OAUTH_AUTHORIZATION_ID_PARAM,
  supabaseErrorCode,
  userMetadataKey,
} from "./auth.constants";
import {
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  buildIssuedSession,
  buildRequest,
  buildRequestWithSession,
  SESSION_COOKIE_NAME,
  storedTokens,
  supabaseUser,
  TOKEN_ENDPOINT,
  USER_ENDPOINT,
} from "./proxy-session.fixtures";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

// The request's own cookie jar stands in for the one Next.js hands a route.
function mockCookiesOf(request: NextRequest) {
  vi.mocked(cookies).mockResolvedValue(
    request.cookies as unknown as Awaited<ReturnType<typeof cookies>>,
  );
}

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", FAKE_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", FAKE_ANON_KEY);
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

describe("authenticate", () => {
  it("reports signed out without asking Supabase when there is no session", async () => {
    mockCookiesOf(buildRequest());

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("returns the user Supabase vouches for", async () => {
    server.use(http.get(USER_ENDPOINT, () => HttpResponse.json(supabaseUser)));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await authenticate()).toEqual({
      status: AuthenticationStatus.SignedIn,
      user: {
        id: supabaseUser.id,
        email: supabaseUser.email,
        isReadOnly: false,
        timeZone: null,
      },
    });
  });

  it("reports signed out when Supabase rejects the token", async () => {
    server.use(
      http.get(USER_ENDPOINT, () =>
        HttpResponse.json({ code: 403, error_code: supabaseErrorCode.badJwt }, { status: 403 }),
      ),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("reports unavailable, not signed out, when Supabase cannot be reached", async () => {
    server.use(http.get(USER_ENDPOINT, () => HttpResponse.error()));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await authenticate()).toEqual({ status: AuthenticationStatus.Unavailable });
  });
});

describe("signInWithPassword", () => {
  const email = "demo@example.test";
  const password = "demo-password";

  it("stores the session Supabase issues", async () => {
    let sent: unknown;
    server.use(
      http.post(TOKEN_ENDPOINT, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...buildIssuedSession(), user: supabaseUser });
      }),
    );
    const request = buildRequest();
    mockCookiesOf(request);

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.SignedIn);
    expect(sent).toMatchObject({ email, password });
    expect(request.cookies.get(SESSION_COOKIE_NAME)).toBeDefined();
  });

  it("reports refused credentials, storing no session", async () => {
    server.use(
      http.post(TOKEN_ENDPOINT, () =>
        HttpResponse.json(
          { code: 400, error_code: supabaseErrorCode.invalidCredentials },
          { status: 400 },
        ),
      ),
    );
    const request = buildRequest();
    mockCookiesOf(request);

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.Refused);
    expect(request.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
  });

  it("reports unavailable when Supabase cannot be reached", async () => {
    server.use(http.post(TOKEN_ENDPOINT, () => HttpResponse.error()));
    mockCookiesOf(buildRequest());

    expect(await signInWithPassword(email, password)).toBe(PasswordSignInStatus.Unavailable);
  });
});

describe("saveUserTimeZone", () => {
  it("writes the zone into the user's own metadata", async () => {
    let sent: unknown;
    server.use(
      http.put(USER_ENDPOINT, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(supabaseUser);
      }),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await saveUserTimeZone("Europe/Berlin")).toBe(true);
    expect(sent).toMatchObject({ data: { [userMetadataKey.timeZone]: "Europe/Berlin" } });
  });

  it("reports that nothing was saved when Supabase cannot be reached", async () => {
    server.use(http.put(USER_ENDPOINT, () => HttpResponse.error()));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await saveUserTimeZone("Europe/Berlin")).toBe(false);
  });
});

describe("readAuthorizationId", () => {
  it("reads the id Supabase sends the browser with", () => {
    expect(readAuthorizationId({ [OAUTH_AUTHORIZATION_ID_PARAM]: "abc_DEF-123" })).toBe(
      "abc_DEF-123",
    );
  });

  it.each([undefined, "", "../user", "a/b", ["one", "two"]])("refuses %j", (value) => {
    expect(readAuthorizationId({ [OAUTH_AUTHORIZATION_ID_PARAM]: value })).toBeNull();
  });
});

describe("the consent request", () => {
  const authorizationId = "auth-123";
  const authorizationEndpoint = `${FAKE_SUPABASE_URL}${AUTH_BASE_PATH}/oauth/authorizations/${authorizationId}`;
  const consentEndpoint = `${authorizationEndpoint}/consent`;
  const clientRedirect = "https://claude.ai/api/mcp/auth_callback";

  it("is shown with the program asking and where the browser returns", async () => {
    let token: string | null = null;
    server.use(
      http.get(authorizationEndpoint, ({ request }) => {
        token = request.headers.get("authorization");
        return HttpResponse.json({
          authorization_id: authorizationId,
          redirect_uri: clientRedirect,
          client: { id: "client-1", name: "Claude", uri: "", logo_uri: "" },
          user: { id: supabaseUser.id, email: supabaseUser.email },
          scope: "email",
        });
      }),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await lookUpAuthorization(authorizationId)).toEqual({
      status: AuthorizationLookupStatus.Pending,
      request: {
        id: authorizationId,
        clientName: "Claude",
        redirectUri: clientRedirect,
      },
    });
    expect(token).toBe(`Bearer ${storedTokens.accessToken}`);
  });

  it("goes straight on when the user has allowed the program before", async () => {
    const redirectUrl = `${clientRedirect}?code=c&state=s`;
    server.use(
      http.get(authorizationEndpoint, () => HttpResponse.json({ redirect_url: redirectUrl })),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await lookUpAuthorization(authorizationId)).toEqual({
      status: AuthorizationLookupStatus.Decided,
      redirectUrl,
    });
  });

  it("is unknown once expired", async () => {
    server.use(
      http.get(authorizationEndpoint, () =>
        HttpResponse.json({ code: 404, msg: "authorization not found" }, { status: 404 }),
      ),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await lookUpAuthorization(authorizationId)).toEqual({
      status: AuthorizationLookupStatus.Unknown,
    });
  });

  it("is unknown, without asking Supabase, for an id that cannot be one", async () => {
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await lookUpAuthorization("../../admin")).toEqual({
      status: AuthorizationLookupStatus.Unknown,
    });
  });

  it("is unavailable when Supabase cannot be reached", async () => {
    server.use(http.get(authorizationEndpoint, () => HttpResponse.error()));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await lookUpAuthorization(authorizationId)).toEqual({
      status: AuthorizationLookupStatus.Unavailable,
    });
  });

  it.each([
    [ConsentDecision.Allow, "approve"],
    [ConsentDecision.Deny, "deny"],
  ])("records %s and returns where the browser goes", async (decision, action) => {
    let sent: unknown;
    const redirectUrl = `${clientRedirect}?state=s`;
    server.use(
      http.post(consentEndpoint, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ redirect_url: redirectUrl });
      }),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await decideAuthorization(authorizationId, decision)).toEqual({
      isOk: true,
      redirectUrl,
    });
    expect(sent).toEqual({ action });
  });

  it("reports a decision on an expired request", async () => {
    server.use(
      http.post(consentEndpoint, () =>
        HttpResponse.json({ code: 404, msg: "authorization not found" }, { status: 404 }),
      ),
    );
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await decideAuthorization(authorizationId, ConsentDecision.Allow)).toEqual({
      isOk: false,
      reason: ConsentFailure.Unknown,
    });
  });

  it("reports a decision Supabase could not be reached for", async () => {
    server.use(http.post(consentEndpoint, () => HttpResponse.error()));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await decideAuthorization(authorizationId, ConsentDecision.Deny)).toEqual({
      isOk: false,
      reason: ConsentFailure.Unavailable,
    });
  });
});

describe("sendMagicLink", () => {
  const otpEndpoint = new URL(AUTH_OTP_PATH, FAKE_SUPABASE_URL).href;
  const email = "stranger@example.test";
  const callbackUrl = "http://localhost:3000/auth/callback";

  function answerOtp(status: number, errorCode: string, message = `Supabase says ${errorCode}`) {
    server.use(
      http.post(otpEndpoint, () =>
        HttpResponse.json({ code: status, error_code: errorCode, msg: message }, { status }),
      ),
    );
  }

  it("accepts an address that has no account while sign-ups are closed, logging nothing", async () => {
    answerOtp(422, supabaseErrorCode.signupDisabled);
    mockCookiesOf(buildRequest());
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.Accepted,
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("accepts an address made to wait between links, logging nothing", async () => {
    answerOtp(
      429,
      supabaseErrorCode.overEmailSendRateLimit,
      "For security purposes, you can only request this after 42 seconds.",
    );
    mockCookiesOf(buildRequest());
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.Accepted,
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("accepts the request but logs when the project's email quota is spent", async () => {
    answerOtp(429, supabaseErrorCode.overEmailSendRateLimit, "Email rate limit exceeded");
    mockCookiesOf(buildRequest());
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.Accepted,
    });
    expect(consoleErrorSpy).toHaveBeenCalledOnce();
    expect(String(consoleErrorSpy.mock.calls[0]?.[0])).toContain("Email rate limit exceeded");
  });

  it("reports a rate limit on the network", async () => {
    answerOtp(429, supabaseErrorCode.overRequestRateLimit);
    mockCookiesOf(buildRequest());

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.RateLimited,
    });
  });

  it("reports unavailable and logs Supabase's error, without the address, on a failure", async () => {
    // What Supabase answers when its mail service fails.
    answerOtp(500, "unexpected_failure");
    mockCookiesOf(buildRequest());
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.Unavailable,
    });
    expect(consoleErrorSpy).toHaveBeenCalledOnce();
    const logged = String(consoleErrorSpy.mock.calls[0]?.[0]);
    expect(logged).toContain("500");
    expect(logged).toContain("Supabase says unexpected_failure");
    expect(logged).not.toContain(email);
  });

  it("reports unavailable and logs when Supabase cannot be reached", async () => {
    server.use(http.post(otpEndpoint, () => HttpResponse.error()));
    mockCookiesOf(buildRequest());
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendMagicLink(email, callbackUrl)).toEqual({
      status: MagicLinkRequestStatus.Unavailable,
    });
    expect(consoleErrorSpy).toHaveBeenCalledOnce();
  });
});
