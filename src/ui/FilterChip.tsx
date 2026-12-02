"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { buildAskedHrefProps } from "@/ui/asked-href";
import {
  FILTER_CHIP_CLASS,
  FILTER_CHIP_COUNT_OFF_CLASS,
  FILTER_CHIP_COUNT_ON_CLASS,
  FILTER_CHIP_OFF_CLASS,
  FILTER_CHIP_ON_CLASS,
} from "@/ui/filter-chip";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";

/** A filter that is on or off; `href` is the list with it switched the other way. */
export type FilterToggle = {
  isOn: boolean;
  href: string;
  /** Items of the whole list it would let through. */
  count: number;
};

export type FilterChipProps = FilterToggle & {
  children: ReactNode;
};

/** A pressed or unpressed button that leads to the list with its filter switched. */
export function FilterChip({ isOn, href, count, children }: FilterChipProps) {
  const router = useRouter();
  const isHydrated = useIsHydrated();

  function handleClick() {
    router.push(href, { scroll: false });
  }

  return (
    <button
      type="button"
      aria-pressed={isOn}
      disabled={!isHydrated}
      onClick={handleClick}
      {...buildAskedHrefProps(href)}
      className={cn(
        FILTER_CHIP_CLASS,
        isOn ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
        !isHydrated && AWAITING_HYDRATION_CLASS,
      )}
    >
      {children}{" "}
      <span
        className={cn(
          "font-mono text-xs",
          isOn ? FILTER_CHIP_COUNT_ON_CLASS : FILTER_CHIP_COUNT_OFF_CLASS,
        )}
      >
        {count}
      </span>
    </button>
  );
}
