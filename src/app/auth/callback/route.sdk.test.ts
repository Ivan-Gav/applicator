import { randomUUID } from "node:crypto";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMagicLink } from "@/adapters/supabase/auth";
import {
  AUTH_OTP_PATH,
  AUTH_TOKEN_PATH,
  callbackParam,
  supabaseErrorCode,
} from "@/adapters/supabase/auth.constants";
import {
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  buildSessionCookies,
  supabaseUser,
  USER_ENDPOINT,
} from "@/adapters/supabase/proxy-session.fixtures";
import { buildMagicLinkCallbackPath, routes, buildSignInPath } from "@/app/routes";
import { MagicLinkRequestStatus, SignInFailureReason } from "@/domain/user/model";
import { GET } from "./route";

// The adapter and the Supabase SDK run unmocked; only the network is faked.
// Response bodies match what a local GoTrue returns for the same request.

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const ORIGIN = "http://localhost:3000";
const otpEndpoint = new URL(AUTH_OTP_PATH, FAKE_SUPABASE_URL).href;
const tokenEndpoint = new URL(AUTH_TOKEN_PATH, FAKE_SUPABASE_URL).href;

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", FAKE_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", FAKE_ANON_KEY);
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
afterAll(() => server.close());

// cookies() reads the jar of the request being served.
function serveCookiesOf(request: NextRequest): NextRequest {
  vi.mocked(cookies).mockResolvedValue(
    request.cookies as unknown as Awaited<ReturnType<typeof cookies>>,
  );
  return request;
}

function buildCookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

/** The cookies a browser carries back after requesting a link: the PKCE verifier. */
async function requestLinkCookies(): Promise<string> {
  server.use(http.post(otpEndpoint, () => HttpResponse.json({})));
  const signIn = serveCookiesOf(new NextRequest(new URL(routes.signIn, ORIGIN)));

  const outcome = await sendMagicLink(
    "ivan@example.test",
    new URL(routes.authCallback, ORIGIN).href,
  );

  expect(outcome).toEqual({ status: MagicLinkRequestStatus.Accepted });
  return signIn.cookies.toString();
}

async function requestCallback(
  params: Record<string, string>,
  { cookie = "", redirectTo }: { cookie?: string; redirectTo?: string } = {},
): Promise<Response> {
  const url = new URL(buildMagicLinkCallbackPath(redirectTo), ORIGIN);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  return GET(serveCookiesOf(new NextRequest(url, { headers: { cookie } })));
}

function readLanding(response: Response): string {
  expect(response.status).toBe(307);
  const location = new URL(response.headers.get("location") ?? "");
  expect(location.origin).toBe(ORIGIN);
  return `${location.pathname}${location.search}`;
}

describe("GET /auth/callback against the Supabase SDK", () => {
  it("refuses a malformed code without asking Supabase", async () => {
    const response = await requestCallback({ [callbackParam.code]: "not-a-real-code" });

    expect(readLanding(response)).toBe(
      buildSignInPath({ reason: SignInFailureReason.LinkInvalid }),
    );
  });

  it("reports a code Supabase does not know as an invalid link", async () => {
    const cookie = await requestLinkCookies();
    const code = randomUUID();
    // The body Supabase's token endpoint receives.
    // eslint-disable-next-line @typescript-eslint/naming-convention
    let exchanged: { auth_code?: string; code_verifier?: string } = {};
    server.use(
      http.post(tokenEndpoint, async ({ request }) => {
        exchanged = (await request.json()) as typeof exchanged;
        return HttpResponse.json(
          {
            code: 404,
            error_code: supabaseErrorCode.flowStateNotFound,
            msg: "invalid flow state, no valid flow state found",
          },
          { status: 404 },
        );
      }),
    );

    const response = await requestCallback({ [callbackParam.code]: code }, { cookie });

    expect(readLanding(response)).toBe(
      buildSignInPath({ reason: SignInFailureReason.LinkInvalid }),
    );
    expect(exchanged.auth_code).toBe(code);
    expect(exchanged.code_verifier).toBeTruthy();
  });

  it("reports the expired-link error Supabase redirects with", async () => {
    const response = await requestCallback({
      [callbackParam.error]: "access_denied",
      [callbackParam.errorCode]: supabaseErrorCode.otpExpired,
      [callbackParam.errorDescription]: "Email link is invalid or has expired",
    });

    expect(readLanding(response)).toBe(
      buildSignInPath({ reason: SignInFailureReason.LinkExpired }),
    );
  });

  it("asks for the same browser when the request carries no verifier", async () => {
    const response = await requestCallback({ [callbackParam.code]: randomUUID() });

    expect(readLanding(response)).toBe(
      buildSignInPath({ reason: SignInFailureReason.VerifierMissing }),
    );
  });

  it("sends a replayed callback with a live session to its destination", async () => {
    server.use(http.get(USER_ENDPOINT, () => HttpResponse.json(supabaseUser)));

    const response = await requestCallback(
      { [callbackParam.code]: randomUUID() },
      { cookie: buildCookieHeader(buildSessionCookies(3600)), redirectTo: "/applications/42" },
    );

    expect(readLanding(response)).toBe("/applications/42");
  });
});
