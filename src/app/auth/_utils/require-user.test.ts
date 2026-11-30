import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/adapters/supabase/auth";
import {
  REQUESTED_PATH_HEADER,
  routes,
  buildSignInPath,
  SIGN_IN_REASON_HEADER,
} from "@/app/routes";
import {
  type Authentication,
  AuthenticationStatus,
  SignInFailureReason,
  type User,
} from "@/domain/user/model";
import { AuthUnavailableError, isAuthUnavailable } from "./auth-unavailable-error";
import { requireUser } from "./require-user";

vi.mock("@/adapters/supabase/auth", () => ({ authenticate: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/navigation", () => ({
  // The real redirect() throws to abort rendering; so does this one.
  redirect: vi.fn(() => {
    throw new Error("redirected");
  }),
}));

const user: User = {
  id: "00000000-0000-4000-8000-000000000000",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T08:30:00.000Z"),
  isReadOnly: false,
  timeZone: null,
};

function mockAuthentication(
  authentication: Authentication,
  requestHeaders: Record<string, string> = {},
) {
  vi.mocked(authenticate).mockResolvedValue(authentication);
  vi.mocked(headers).mockResolvedValue(new Headers(requestHeaders));
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("requireUser", () => {
  it("returns the signed-in user", async () => {
    mockAuthentication({ status: AuthenticationStatus.SignedIn, user });

    await expect(requireUser()).resolves.toEqual(user);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to sign-in, carrying the requested path", async () => {
    mockAuthentication(
      { status: AuthenticationStatus.SignedOut },
      { [REQUESTED_PATH_HEADER]: "/applications?status=offer" },
    );

    await expect(requireUser()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(
      buildSignInPath({ redirectTo: "/applications?status=offer" }),
    );
  });

  it("sends a signed-out visitor to plain sign-in when the requested path is unknown", async () => {
    mockAuthentication({ status: AuthenticationStatus.SignedOut });

    await expect(requireUser()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(buildSignInPath());
  });

  it("drops a requested path that leads off-site", async () => {
    mockAuthentication(
      { status: AuthenticationStatus.SignedOut },
      { [REQUESTED_PATH_HEADER]: "//evil.com" },
    );

    await expect(requireUser()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(buildSignInPath());
  });

  it("says the session expired when the proxy found it so", async () => {
    mockAuthentication(
      { status: AuthenticationStatus.SignedOut },
      {
        [SIGN_IN_REASON_HEADER]: SignInFailureReason.SessionExpired,
        [REQUESTED_PATH_HEADER]: routes.applications,
      },
    );

    await expect(requireUser()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(
      buildSignInPath({
        reason: SignInFailureReason.SessionExpired,
        redirectTo: routes.applications,
      }),
    );
  });

  it("ignores a reason it does not know", async () => {
    mockAuthentication(
      { status: AuthenticationStatus.SignedOut },
      { [SIGN_IN_REASON_HEADER]: "<script>" },
    );

    await expect(requireUser()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(buildSignInPath());
  });

  it("does not treat an outage as signed out", async () => {
    mockAuthentication({ status: AuthenticationStatus.Unavailable });

    const error: unknown = await requireUser().catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(AuthUnavailableError);
    expect(isAuthUnavailable(error as AuthUnavailableError)).toBe(true);
    expect(redirect).not.toHaveBeenCalled();
  });
});
