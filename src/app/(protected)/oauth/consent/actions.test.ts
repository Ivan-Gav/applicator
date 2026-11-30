import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decideAuthorization } from "@/adapters/supabase/auth";
import { ReadOnlyAccountError } from "@/app/auth/_utils/read-only-account-error";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { ConsentDecision, ConsentFailure } from "@/domain/user/model";
import { decideConsent } from "./actions";

vi.mock("@/adapters/supabase/auth", () => ({ decideAuthorization: vi.fn() }));
vi.mock("@/app/auth/_utils/require-writer", () => ({ requireWriter: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Redirected(url);
  }),
}));

class Redirected extends Error {}

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  isReadOnly: false,
  timeZone: null,
};
const CLIENT_REDIRECT = "https://claude.ai/api/mcp/auth_callback?code=c&state=s";

beforeEach(() => {
  vi.mocked(requireWriter).mockResolvedValue(sessionUser);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("decideConsent", () => {
  it.each([ConsentDecision.Allow, ConsentDecision.Deny])(
    "records %s and sends the browser back to the program",
    async (decision) => {
      vi.mocked(decideAuthorization).mockResolvedValue({ ok: true, redirectUrl: CLIENT_REDIRECT });

      await expect(decideConsent("auth-123", decision)).rejects.toBeInstanceOf(Redirected);
      expect(decideAuthorization).toHaveBeenCalledWith("auth-123", decision);
      expect(redirect).toHaveBeenCalledWith(CLIENT_REDIRECT);
    },
  );

  it("says why when the decision was not recorded", async () => {
    vi.mocked(decideAuthorization).mockResolvedValue({
      ok: false,
      reason: ConsentFailure.Unavailable,
    });

    expect(await decideConsent("auth-123", ConsentDecision.Allow)).toBe(ConsentFailure.Unavailable);
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    [42, ConsentDecision.Allow],
    ["auth-123", "maybe"],
  ])("decides nothing for %j and %j", async (authorizationId, decision) => {
    expect(await decideConsent(authorizationId, decision)).toBe(ConsentFailure.Unknown);
    expect(decideAuthorization).not.toHaveBeenCalled();
  });

  it("lets no read-only account connect a program", async () => {
    vi.mocked(requireWriter).mockRejectedValue(new ReadOnlyAccountError());

    await expect(decideConsent("auth-123", ConsentDecision.Allow)).rejects.toBeInstanceOf(
      ReadOnlyAccountError,
    );
    expect(decideAuthorization).not.toHaveBeenCalled();
  });
});
