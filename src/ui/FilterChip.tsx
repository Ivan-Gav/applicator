"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  filterChipClass,
  filterChipCountOffClass,
  filterChipCountOnClass,
  filterChipOffClass,
  filterChipOnClass,
} from "@/ui/filter-chip";
import { awaitingHydrationClass, useHydrated } from "@/ui/hooks/use-hydrated";

/** A filter that is on or off; `href` is the list with it switched the other way. */
export type FilterToggle = {
  on: boolean;
  href: string;
  /** Items of the whole list it would let through. */
  count: number;
};

/** A pressed or unpressed button that leads to the list with its filter switched. */
export function FilterChip({ on, href, count, children }: FilterToggle & { children: ReactNode }) {
  const router = useRouter();
  const hydrated = useHydrated();

  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={!hydrated}
      onClick={() => router.push(href, { scroll: false })}
      className={cn(
        filterChipClass,
        on ? filterChipOnClass : filterChipOffClass,
        !hydrated && awaitingHydrationClass,
      )}
    >
      {children}{" "}
      <span
        className={cn("font-mono text-xs", on ? filterChipCountOnClass : filterChipCountOffClass)}
      >
        {count}
      </span>
    </button>
  );
}
