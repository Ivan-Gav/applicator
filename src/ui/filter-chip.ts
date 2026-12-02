// A filter chip's look: the lists' filters, the dashboard's ranges, and the landing page's pictures.
// Below wide it is 36px high, for touch, and never wraps inside.
export const FILTER_CHIP_CLASS =
  "inline-flex h-7.5 shrink-0 items-center gap-1.75 rounded-full border px-2.75 text-[13px] whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:h-9 max-wide:px-3.25";

export const FILTER_CHIP_ON_CLASS = "border-foreground bg-foreground text-chip-on-fg";
export const FILTER_CHIP_OFF_CLASS = "border-border text-foreground hover:border-input";
// The count inside a chip.
export const FILTER_CHIP_COUNT_ON_CLASS = "text-chip-on-count";
export const FILTER_CHIP_COUNT_OFF_CLASS = "text-muted-foreground";
