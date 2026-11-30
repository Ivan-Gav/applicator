import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/adapters/supabase/auth";
import { afterSignInRoute, REQUESTED_PATH_HEADER, buildSignInPath } from "@/app/routes";
import { type Authentication, AuthenticationStatus, type User } from "@/domain/user/model";
import { requireAnonymous } from "./require-anonymous";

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

const signedIn: Authentication = { status: AuthenticationStatus.SignedIn, user };

function mockAuthentication(authentication: Authentication, requested?: string) {
  vi.mocked(authenticate).mockResolvedValue(authentication);
  vi.mocked(headers).mockResolvedValue(
    new Headers(requested === undefined ? {} : { [REQUESTED_PATH_HEADER]: requested }),
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("requireAnonymous", () => {
  it("lets a signed-out visitor through", async () => {
    mockAuthentication({ status: AuthenticationStatus.SignedOut }, buildSignInPath());

    await expect(requireAnonymous()).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("lets a visitor through while Supabase is unreachable", async () => {
    mockAuthentication({ status: AuthenticationStatus.Unavailable }, buildSignInPath());

    await expect(requireAnonymous()).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends a signed-in user to the default destination", async () => {
    mockAuthentication(signedIn, buildSignInPath());

    await expect(requireAnonymous()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(afterSignInRoute);
  });

  it("sends a signed-in user to the destination the URL asks for", async () => {
    mockAuthentication(signedIn, buildSignInPath({ redirectTo: "/applications?status=offer" }));

    await expect(requireAnonymous()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith("/applications?status=offer");
  });

  it.each(["//evil.com", "https://evil.com", "/\\evil.com"])(
    "refuses the foreign destination %j",
    async (redirectTo) => {
      mockAuthentication(signedIn, buildSignInPath({ redirectTo }));

      await expect(requireAnonymous()).rejects.toThrow("redirected");
      expect(redirect).toHaveBeenCalledWith(afterSignInRoute);
    },
  );

  it("sends a signed-in user to the default when the requested path is unknown", async () => {
    mockAuthentication(signedIn);

    await expect(requireAnonymous()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith(afterSignInRoute);
  });
});
