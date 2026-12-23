import { describe, expect, it } from "vitest";
import {
  canSelectAllMatching,
  getSelectedApplications,
  getShownCheckedState,
} from "./row-selection";

const allMatching = [
  { id: "a", status: "applied" },
  { id: "b", status: "interview" },
  { id: "c", status: "applied" },
] as const;

describe("getSelectedApplications", () => {
  it("returns the ticked rows that still match, in the list's order", () => {
    const selection = { scope: "active", ids: new Set(["c", "gone", "a"]), notice: null };

    expect(getSelectedApplications(selection, "active", allMatching)).toEqual([
      { id: "a", status: "applied" },
      { id: "c", status: "applied" },
    ]);
  });

  it("selects nothing once the scope has changed", () => {
    const selection = { scope: "active", ids: new Set(["a"]), notice: null };

    expect(getSelectedApplications(selection, "active?q=acme", allMatching)).toEqual([]);
  });
});

describe("getShownCheckedState", () => {
  it("is unticked while no row shown is ticked, whatever is ticked beyond them", () => {
    expect(getShownCheckedState(new Set(["c"]), ["a", "b"])).toBe(false);
  });

  it("is mixed while only some rows shown are ticked", () => {
    expect(getShownCheckedState(new Set(["a"]), ["a", "b"])).toBe("indeterminate");
  });

  it("is ticked once every row shown is", () => {
    expect(getShownCheckedState(new Set(["a", "b"]), ["a", "b"])).toBe(true);
  });
});

describe("canSelectAllMatching", () => {
  it("offers it once every row shown is ticked and more rows match", () => {
    expect(canSelectAllMatching(new Set(["a", "b"]), ["a", "b"], 3)).toBe(true);
  });

  it("does not offer it while a row shown is unticked", () => {
    expect(canSelectAllMatching(new Set(["a"]), ["a", "b"], 3)).toBe(false);
  });

  it("does not offer it once every matching row is ticked", () => {
    expect(canSelectAllMatching(new Set(["a", "b", "c"]), ["a", "b"], 3)).toBe(false);
  });

  it("does not offer it when every matching row is shown", () => {
    expect(canSelectAllMatching(new Set(["a", "b"]), ["a", "b"], 2)).toBe(false);
  });
});
