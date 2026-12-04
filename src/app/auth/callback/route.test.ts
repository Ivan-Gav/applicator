import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  authenticate,
  completeSignInFromCallback,
  type SignInCompletion,
} from "@/adapters/supabase/auth";
import { AFTER_SIGN_IN_ROUTE, buildMagicLinkCallbackPath, buildSignInPath } from "@/app/routes";
import {
  type Authentication,
  AuthenticationStatus,
  SignInFailureReason,
} from "@/domain/user/model";
import { GET } from "./route";

vi.mock("@/adapters/supabase/auth", () => ({
  authenticate: vi.fn(),
  completeSignInFromCallback: vi.fn(),
}));

const ORIGIN = "http://localhost:3000";

function mockAuthentication(
  authentication: Authentication,
  completion: SignInCompletion = { isOk: true },
) {
  vi.mocked(authenticate).mockResolvedValue(authentication);
  vi.mocked(completeSignInFromCallback).mockResolvedValue(completion);
}

async function requestLanding(redirectTo?: string): Promise<string> {
  const response = await GET(
    new NextRequest(new URL(buildMagicLinkCallbackPath(redirectTo), ORIGIN)),
  );
  const location = new URL(response.headers.get("location") ?? "");
  expect(location.origin).toBe(ORIGIN);
  return `${location.pathname}${location.search}`;
}

const signedOut: Authentication = { status: AuthenticationStatus.SignedOut };

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET /auth/callback", () => {
  it("lands on the default destination without redirectTo", async () => {
    mockAuthentication(signedOut);

    await expect(requestLanding()).resolves.toBe(AFTER_SIGN_IN_ROUTE);
  });

  it("lands on the requested destination", async () => {
    mockAuthentication(signedOut);

    await expect(requestLanding("/applications?status=offer")).resolves.toBe(
      "/applications?status=offer",
    );
  });

  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "/%2Fevil.com"])(
    "refuses the foreign destination %j",
    async (redirectTo) => {
      mockAuthentication(signedOut);

      await expect(requestLanding(redirectTo)).resolves.toBe(AFTER_SIGN_IN_ROUTE);
    },
  );

  it("keeps the destination on the way back to sign-in after a failure", async () => {
    mockAuthentication(signedOut, { isOk: false, reason: SignInFailureReason.LinkExpired });

    await expect(requestLanding("/applications/42")).resolves.toBe(
      buildSignInPath({ reason: SignInFailureReason.LinkExpired, redirectTo: "/applications/42" }),
    );
  });

  it("drops a foreign destination on the way back to sign-in", async () => {
    mockAuthentication(signedOut, { isOk: false, reason: SignInFailureReason.LinkInvalid });

    await expect(requestLanding("//evil.com")).resolves.toBe(
      buildSignInPath({ reason: SignInFailureReason.LinkInvalid }),
    );
  });
});
