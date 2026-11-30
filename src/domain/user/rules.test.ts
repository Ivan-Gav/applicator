import { describe, expect, it } from "vitest";
import { canWrite } from "./rules";

describe("canWrite", () => {
  it("lets an ordinary user write", () => {
    expect(canWrite({ isReadOnly: false })).toBe(true);
  });

  it("refuses a read-only user", () => {
    expect(canWrite({ isReadOnly: true })).toBe(false);
  });
});
