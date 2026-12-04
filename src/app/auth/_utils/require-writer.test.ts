import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/domain/user/model";
import { ReadOnlyAccountError } from "./read-only-account-error";
import { requireUser } from "./require-user";
import { requireWriter } from "./require-writer";

vi.mock("./require-user", () => ({ requireUser: vi.fn() }));

const user: User = {
  id: "00000000-0000-4000-8000-000000000000",
  email: "ivan@example.test",
  isReadOnly: false,
  timeZone: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("requireWriter", () => {
  it("returns a user who may write", async () => {
    vi.mocked(requireUser).mockResolvedValue(user);

    await expect(requireWriter()).resolves.toEqual(user);
  });

  it("refuses a read-only user", async () => {
    vi.mocked(requireUser).mockResolvedValue({ ...user, isReadOnly: true });

    await expect(requireWriter()).rejects.toBeInstanceOf(ReadOnlyAccountError);
  });

  it("passes on what requireUser() throws for a signed-out visitor", async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error("redirected"));

    await expect(requireWriter()).rejects.toThrow("redirected");
  });
});
