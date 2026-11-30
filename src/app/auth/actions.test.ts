import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authenticate,
  sendMagicLink,
  signInWithPassword,
  signOutCurrentSession,
} from "@/adapters/supabase/auth";
import { magicLinkCallbackPath, redirectToParam, routes } from "@/app/routes";
import {
  AuthenticationStatus,
  DemoEntryFailure,
  MagicLinkRequestStatus,
  PasswordSignInStatus,
} from "@/domain/user/model";
import { enterDemo, leaveDemo, requestMagicLink } from "./actions";

vi.mock("@/adapters/supabase/auth", () => ({
  authenticate: vi.fn(),
  sendMagicLink: vi.fn(),
  signInWithPassword: vi.fn(),
  signOutCurrentSession: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  // The real redirect() throws to end the action; so does this one.
  redirect: vi.fn(() => {
    throw new Error("redirected");
  }),
}));

const origin = "http://localhost:3000";
const email = "ivan@example.test";

function sentCallbackUrl(): URL {
  const [, callbackUrl] = vi.mocked(sendMagicLink).mock.calls[0] ?? [];
  return new URL(callbackUrl ?? "");
}

beforeEach(() => {
  vi.mocked(headers).mockResolvedValue(new Headers({ origin }));
  vi.mocked(sendMagicLink).mockResolvedValue({ status: MagicLinkRequestStatus.Sent });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("requestMagicLink", () => {
  it("sends a link to the callback on the requesting origin", async () => {
    await expect(requestMagicLink(null, { email })).resolves.toEqual({
      status: MagicLinkRequestStatus.Sent,
    });

    expect(sendMagicLink).toHaveBeenCalledWith(email, `${origin}${routes.authCallback}`);
  });

  it("carries a same-site destination into the link", async () => {
    await requestMagicLink("/applications?status=offer", { email });

    expect(sentCallbackUrl().origin).toBe(origin);
    expect(sentCallbackUrl().pathname).toBe(routes.authCallback);
    expect(sentCallbackUrl().searchParams.get(redirectToParam)).toBe("/applications?status=offer");
  });

  it.each([
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "/%2Fevil.com",
    "javascript:alert(1)",
    42,
  ])(
    "refuses the foreign destination %j, leaving the callback on its default",
    async (redirectTo) => {
      await requestMagicLink(redirectTo, { email });

      expect(sendMagicLink).toHaveBeenCalledWith(email, `${origin}${magicLinkCallbackPath()}`);
    },
  );

  it("sends nothing for an invalid address", async () => {
    await expect(requestMagicLink("/applications", { email: "not-an-address" })).resolves.toEqual({
      status: MagicLinkRequestStatus.InvalidEmail,
    });

    expect(sendMagicLink).not.toHaveBeenCalled();
  });
});

describe("enterDemo", () => {
  const demo = { email: "demo@example.test", password: "demo-password" };

  beforeEach(() => {
    vi.stubEnv("DEMO_ACCOUNT_EMAIL", demo.email);
    vi.stubEnv("DEMO_ACCOUNT_PASSWORD", demo.password);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("signs in as the demo account and opens the applications", async () => {
    vi.mocked(signInWithPassword).mockResolvedValue(PasswordSignInStatus.SignedIn);

    await expect(enterDemo()).rejects.toThrow("redirected");

    expect(signInWithPassword).toHaveBeenCalledWith(demo.email, demo.password);
    expect(redirect).toHaveBeenCalledWith(routes.applications);
  });

  it.each(["DEMO_ACCOUNT_EMAIL", "DEMO_ACCOUNT_PASSWORD"])(
    "tries no sign-in when %s is not set",
    async (name) => {
      vi.stubEnv(name, "");

      await expect(enterDemo()).resolves.toBe(DemoEntryFailure.NotConfigured);

      expect(signInWithPassword).not.toHaveBeenCalled();
    },
  );

  it.each([
    [PasswordSignInStatus.Refused, DemoEntryFailure.Refused],
    [PasswordSignInStatus.Unavailable, DemoEntryFailure.Unavailable],
  ])("reports a sign-in that ended %s, without redirecting", async (status, failure) => {
    vi.mocked(signInWithPassword).mockResolvedValue(status);

    await expect(enterDemo()).resolves.toBe(failure);

    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("leaveDemo", () => {
  it("signs this session out and returns to the landing page", async () => {
    vi.mocked(authenticate).mockResolvedValue({
      status: AuthenticationStatus.SignedIn,
      user: {
        id: "demo-id",
        email: "demo@example.test",
        createdAt: new Date(),
        readOnly: true,
        timeZone: null,
      },
    });

    await expect(leaveDemo()).rejects.toThrow("redirected");

    expect(signOutCurrentSession).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(routes.home);
  });
});
