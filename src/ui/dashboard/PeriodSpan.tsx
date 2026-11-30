import { cn } from "@/lib/utils";
import { HINT_CLASS } from "./DashboardCard";

export type PeriodSpanProps = {
  /** The period, e.g. "1 Sep – 30 Nov". */
  span: string;
};

/** The period a card counts over, beside its title. */
export function PeriodSpan({ span }: PeriodSpanProps) {
  return <span className={cn(HINT_CLASS, "font-mono")}>{span}</span>;
}
