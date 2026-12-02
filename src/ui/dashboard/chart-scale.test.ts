import { describe, expect, it } from "vitest";
import {
  MAX_X_LABELS,
  NARROW_MAX_CHART_POINTS,
  NARROW_MAX_X_LABELS,
  calculateXLabelInterval,
  calculateYScale,
  calculateYTicks,
} from "./chart-scale";

describe("calculateYScale", () => {
  it("tops out at four at the least, so a few applications do not fill the height", () => {
    expect(calculateYScale(0)).toEqual({ step: 1, top: 4 });
    expect(calculateYScale(2)).toEqual({ step: 1, top: 4 });
  });

  it.each([
    [4, { step: 1, top: 4 }],
    [5, { step: 2, top: 6 }],
    [8, { step: 2, top: 8 }],
    [9, { step: 5, top: 10 }],
    [20, { step: 5, top: 20 }],
    [21, { step: 10, top: 30 }],
    [140, { step: 10, top: 140 }],
  ])("steps by 1, 2, 5 or 10: largest %i gives %o", (largest, scale) => {
    expect(calculateYScale(largest)).toEqual(scale);
  });
});

describe("calculateYTicks", () => {
  it("runs from zero to the top", () => {
    expect(calculateYTicks({ step: 2, top: 6 })).toEqual([0, 2, 4, 6]);
  });
});

describe("calculateXLabelInterval", () => {
  it("labels every bucket while they fit", () => {
    expect(calculateXLabelInterval(MAX_X_LABELS)).toBe(1);
  });

  it("skips buckets so that no more labels show than fit", () => {
    expect(calculateXLabelInterval(MAX_X_LABELS + 1)).toBe(2);
    expect(Math.ceil(365 / calculateXLabelInterval(365))).toBeLessThanOrEqual(MAX_X_LABELS);
  });
});

describe("calculateXLabelInterval on narrow", () => {
  it(`shows at most ${NARROW_MAX_X_LABELS} labels for the most points narrow allows`, () => {
    expect(
      Math.ceil(
        NARROW_MAX_CHART_POINTS /
          calculateXLabelInterval(NARROW_MAX_CHART_POINTS, NARROW_MAX_X_LABELS),
      ),
    ).toBeLessThanOrEqual(NARROW_MAX_X_LABELS);
    expect(calculateXLabelInterval(NARROW_MAX_X_LABELS, NARROW_MAX_X_LABELS)).toBe(1);
  });
});
