// The axis never tops out below this, so one or two applications do not fill the height.
const LOWEST_TOP = 4;

/** At most this many bucket labels under the chart. */
export const MAX_X_LABELS = 14;

/** On narrow: at most this many points, and this many labels under them. */
export const NARROW_MAX_CHART_POINTS = 31;
export const NARROW_MAX_X_LABELS = 4;

export type YScale = {
  /** The distance between ticks. */
  step: number;
  /** The value at the top of the axis, a multiple of `step`. */
  top: number;
};

/** Ticks a step of 1, 2, 5 or 10 apart, from 0 to at least {@link LOWEST_TOP}. */
export function calculateYScale(largest: number): YScale {
  const max = Math.max(1, largest);
  const step = max <= 4 ? 1 : max <= 8 ? 2 : max <= 20 ? 5 : 10;
  return { step, top: Math.max(LOWEST_TOP, Math.ceil(max / step) * step) };
}

/** The values the ticks stand at, from 0 to the top. */
export function calculateYTicks({ step, top }: YScale): number[] {
  return Array.from({ length: top / step + 1 }, (_, index) => index * step);
}

/** Every how many buckets a label is shown, so that at most `maxLabels` are. */
export function calculateXLabelInterval(buckets: number, maxLabels = MAX_X_LABELS): number {
  return Math.max(1, Math.ceil(buckets / maxLabels));
}
