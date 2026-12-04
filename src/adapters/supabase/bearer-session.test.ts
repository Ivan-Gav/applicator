import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationStatus } from "@/domain/user/model";
import { supabaseErrorCode, userMetadataKey } from "./auth.constants";
import { getAuthorizationServerUrl, resolveBearerSession } from "./bearer-session";
import {
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  supabaseUser,
  USER_ENDPOINT,
} from "./proxy-session.fixtures";

const TOKEN = "oauth-access-token";
const APPLICATIONS_ENDPOINT = `${FAKE_SUPABASE_URL}/rest/v1/application`;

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

describe("resolveBearerSession", () => {
  it("is the user Supabase vouches for, with the zone saved on the account", async () => {
    let asked: string | null = null;
    server.use(
      http.get(USER_ENDPOINT, ({ request }) => {
        asked = request.headers.get("authorization");
        return HttpResponse.json({
          ...supabaseUser,
          user_metadata: { [userMetadataKey.timeZone]: "Europe/Berlin" },
        });
      }),
    );

    const session = await resolveBearerSession(TOKEN);

    expect(asked).toBe(`Bearer ${TOKEN}`);
    expect(session).toMatchObject({
      status: AuthenticationStatus.SignedIn,
      user: { id: supabaseUser.id, timeZone: "Europe/Berlin" },
    });
  });

  it("queries with the token, so RLS applies", async () => {
    server.use(http.get(USER_ENDPOINT, () => HttpResponse.json(supabaseUser)));
    let queriedWith: string | null = null;
    server.use(
      http.get(APPLICATIONS_ENDPOINT, ({ request }) => {
        queriedWith = request.headers.get("authorization");
        return HttpResponse.json([]);
      }),
    );
    const session = await resolveBearerSession(TOKEN);
    if (session.status !== AuthenticationStatus.SignedIn) {
      throw new Error("expected a signed-in session");
    }

    await session.applications.listActive(supabaseUser.id);

    expect(queriedWith).toBe(`Bearer ${TOKEN}`);
  });

  it("is signed out when Supabase refuses the token", async () => {
    server.use(
      http.get(USER_ENDPOINT, () =>
        HttpResponse.json({ code: 403, error_code: supabaseErrorCode.badJwt }, { status: 403 }),
      ),
    );

    expect(await resolveBearerSession(TOKEN)).toEqual({ status: AuthenticationStatus.SignedOut });
  });

  it("is unavailable, not signed out, when Supabase cannot be reached", async () => {
    server.use(http.get(USER_ENDPOINT, () => HttpResponse.error()));

    expect(await resolveBearerSession(TOKEN)).toEqual({ status: AuthenticationStatus.Unavailable });
  });
});

describe("getAuthorizationServerUrl", () => {
  it("is the project's Auth address, the issuer of its tokens", () => {
    expect(getAuthorizationServerUrl()).toBe(`${FAKE_SUPABASE_URL}/auth/v1`);
  });
});
