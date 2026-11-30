import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveUserTimeZone } from "@/adapters/supabase/auth";
import { ReadOnlyAccountError } from "@/app/auth/_utils/read-only-account-error";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { saveTimeZone } from "./actions";

vi.mock("@/adapters/supabase/auth", () => ({ saveUserTimeZone: vi.fn() }));
vi.mock("@/app/auth/_utils/require-writer", () => ({ requireWriter: vi.fn() }));

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  isReadOnly: false,
  timeZone: "Europe/Berlin",
};

beforeEach(() => {
  vi.mocked(requireWriter).mockResolvedValue(sessionUser);
  vi.mocked(saveUserTimeZone).mockResolvedValue(true);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("saveTimeZone", () => {
  it("saves a zone the account does not have yet", async () => {
    await saveTimeZone("Asia/Tokyo");

    expect(saveUserTimeZone).toHaveBeenCalledExactlyOnceWith("Asia/Tokyo");
  });

  it.each(["Europe/Berlin", "Mars/Olympus", 42])("saves nothing for %j", async (zone) => {
    await saveTimeZone(zone);

    expect(saveUserTimeZone).not.toHaveBeenCalled();
  });

  it("only logs when Supabase did not save it", async () => {
    vi.mocked(saveUserTimeZone).mockResolvedValue(false);
    const loggedSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(saveTimeZone("Asia/Tokyo")).resolves.toBeUndefined();
    expect(loggedSpy).toHaveBeenCalledOnce();
  });

  it("saves nothing for a read-only account", async () => {
    vi.mocked(requireWriter).mockRejectedValue(new ReadOnlyAccountError());

    await expect(saveTimeZone("Asia/Tokyo")).rejects.toBeInstanceOf(ReadOnlyAccountError);
    expect(saveUserTimeZone).not.toHaveBeenCalled();
  });
});
