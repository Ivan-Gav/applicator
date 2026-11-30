import { describe, expect, it } from "vitest";
import { calculateRoundedMedian } from "./median";

describe("calculateRoundedMedian", () => {
  it("is the middle value of an odd count, in any order", () => {
    expect(calculateRoundedMedian([9, 1, 4])).toBe(4);
  });

  it("is the mean of the middle two of an even count, rounded", () => {
    expect(calculateRoundedMedian([1, 2, 4, 10])).toBe(3);
    expect(calculateRoundedMedian([2, 5])).toBe(4);
    expect(calculateRoundedMedian([4, 4])).toBe(4);
  });

  it("sorts by value, not as text", () => {
    expect(calculateRoundedMedian([10, 9, 100])).toBe(10);
  });

  it("is null for no values", () => {
    expect(calculateRoundedMedian([])).toBeNull();
  });

  it("leaves its input as it was", () => {
    const values = [3, 1, 2];
    calculateRoundedMedian(values);

    expect(values).toEqual([3, 1, 2]);
  });
});
