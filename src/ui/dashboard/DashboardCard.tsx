import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

export const BIG_NUMBER_CLASS = "font-display text-[40px] leading-none font-semibold";
export const HUGE_NUMBER_CLASS = "font-display text-[64px] leading-[0.9] font-semibold";
export const HINT_CLASS = "text-[13px] text-muted-foreground";

export type DashboardCardProps = {
  title: string;
  /** Beside the title, at the right. */
  aside?: ReactNode;
  /** The roomier padding of the first row's cards. */
  isRoomy?: boolean;
  className?: string;
  children: ReactNode;
};

/** A titled card of the dashboard; cards in a row stretch to one height. */
export function DashboardCard({
  title,
  aside,
  isRoomy = false,
  className,
  children,
}: DashboardCardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-lg border bg-card",
        isRoomy ? "px-6 pt-5.5 pb-6" : "px-5 pt-4.5 pb-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={titleId} className="font-display text-[19px] font-medium">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
