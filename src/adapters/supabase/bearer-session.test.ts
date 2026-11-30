import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationStatus } from "@/domain/user/model";
import { supabaseErrorCode, userMetadataKey } from "./auth.constants";
import { authorizationServerUrl, bearerSession } from "./bearer-session";
import { fakeAnonKey, fakeSupabaseUrl, supabaseUser, userEndpoint } from "./proxy-session.fixtures";

const token = "oauth-access-token";
const applicationsEndpoint = `${fakeSupabaseUrl}/rest/v1/application`;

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

describe("bearerSession", () => {
  it("is the user Supabase vouches for, with the zone saved on the account", async () => {
    let asked: string | null = null;
    server.use(
      http.get(userEndpoint, ({ request }) => {
        asked = request.headers.get("authorization");
        return HttpResponse.json({
          ...supabaseUser,
          user_metadata: { [userMetadataKey.timeZone]: "Europe/Berlin" },
        });
      }),
    );

    const session = await bearerSession(token);

    expect(asked).toBe(`Bearer ${token}`);
    expect(session).toMatchObject({
      status: AuthenticationStatus.SignedIn,
      user: { id: supabaseUser.id, timeZone: "Europe/Berlin" },
    });
  });

  it("queries with the token, so RLS applies", async () => {
    server.use(http.get(userEndpoint, () => HttpResponse.json(supabaseUser)));
    let queriedWith: string | null = null;
    server.use(
      http.get(applicationsEndpoint, ({ request }) => {
        queriedWith = request.headers.get("authorization");
        return HttpResponse.json([]);
      }),
    );
    const session = await bearerSession(token);
    if (session.status !== AuthenticationStatus.SignedIn) {
      throw new Error("expected a signed-in session");
    }

    await session.applications.listActive(supabaseUser.id);

    expect(queriedWith).toBe(`Bearer ${token}`);
  });

  it("is signed out when Supabase refuses the token", async () => {
    server.use(
      http.get(userEndpoint, () =>
        HttpResponse.json({ code: 403, error_code: supabaseErrorCode.badJwt }, { status: 403 }),
      ),
    );

    expect(await bearerSession(token)).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("is unavailable, not signed out, when Supabase cannot be reached", async () => {
    server.use(http.get(userEndpoint, () => HttpResponse.error()));

    expect(await bearerSession(token)).toEqual({ status: AuthenticationStatus.Unavailable });
  });
});

describe("authorizationServerUrl", () => {
  it("is the project's Auth address, the issuer of its tokens", () => {
    expect(authorizationServerUrl()).toBe(`${fakeSupabaseUrl}/auth/v1`);
  });
});
