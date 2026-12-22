import type { CalendarDay } from "@/lib/calendar-day";

const INPUT_CLASS =
  "h-7.5 min-w-0 rounded-[3px] border border-input bg-card px-2 font-mono text-[13px] text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:h-11 max-medium:w-full max-medium:px-1.5";
// Narrow: the label above its field.
const LABEL_CLASS =
  "inline-flex items-center gap-1.5 text-[13px] text-muted-foreground max-medium:flex-col max-medium:items-stretch";

export type DayFieldProps = {
  label: string;
  /** YYYY-MM-DD, or empty while no day is picked. */
  value: string;
  min?: CalendarDay | undefined;
  max?: CalendarDay | undefined;
  /** Called with what the field holds: YYYY-MM-DD, or empty once cleared. */
  onChange: (value: string) => void;
};

/** One day, picked in the browser's date field, with its label beside it. */
export function DayField({ label, value, min, max, onChange }: DayFieldProps) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
    </label>
  );
}
