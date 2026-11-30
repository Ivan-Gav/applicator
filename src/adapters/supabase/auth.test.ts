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
  PasswordSignInStatus,
} from "@/domain/user/model";
import {
  authenticate,
  readAuthorizationId,
  decideAuthorization,
  lookUpAuthorization,
  saveUserTimeZone,
  signInWithPassword,
} from "./auth";
import {
  AUTH_BASE_PATH,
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
        createdAt: new Date(supabaseUser.created_at),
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
        clientUri: null,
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

    expect(await decideAuthorization(authorizationId, decision)).toEqual({ ok: true, redirectUrl });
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
      ok: false,
      reason: ConsentFailure.Unknown,
    });
  });

  it("reports a decision Supabase could not be reached for", async () => {
    server.use(http.post(consentEndpoint, () => HttpResponse.error()));
    mockCookiesOf(buildRequestWithSession(3600));

    expect(await decideAuthorization(authorizationId, ConsentDecision.Deny)).toEqual({
      ok: false,
      reason: ConsentFailure.Unavailable,
    });
  });
});
