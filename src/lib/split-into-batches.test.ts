import { describe, expect, it } from "vitest";
import { splitIntoBatches } from "./split-into-batches";

describe("splitIntoBatches", () => {
  it("cuts the items into batches of the size, the last one holding the rest", () => {
    expect(splitIntoBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("makes one batch when the items fit", () => {
    expect(splitIntoBatches([1, 2], 2)).toEqual([[1, 2]]);
  });

  it("makes no batch of no items", () => {
    expect(splitIntoBatches([], 2)).toEqual([]);
  });
});
