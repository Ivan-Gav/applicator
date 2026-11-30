import { describe, expect, it } from "vitest";
import { sortMostCommonFirst } from "./most-common-first";

describe("sortMostCommonFirst", () => {
  it("lists each value once, the most frequent first, ties alphabetically", () => {
    expect(sortMostCommonFirst(["b", "a", "c", "c", "b", "c"])).toEqual(["c", "b", "a"]);
    expect(sortMostCommonFirst(["b", "a"])).toEqual(["a", "b"]);
  });

  it("leaves out nulls and keeps spellings that differ in case apart", () => {
    expect(sortMostCommonFirst([null, "LinkedIn", "linkedin", null])).toEqual([
      "linkedin",
      "LinkedIn",
    ]);
  });
});
