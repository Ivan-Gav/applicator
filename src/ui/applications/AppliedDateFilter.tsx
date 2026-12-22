"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CalendarDay } from "@/lib/calendar-day";
import { cn } from "@/lib/utils";
import {
  ASKED_HREF_EVENT,
  announceAskedHref,
  findAskedHref,
  isStartingOver,
} from "@/ui/asked-href";
import { DayField } from "@/ui/DayField";
import { FILTER_CHIP_CLASS, FILTER_CHIP_OFF_CLASS, FILTER_CHIP_ON_CLASS } from "@/ui/filter-chip";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { messages } from "@/ui/messages";

/** Where the date filter leads, and what the URL carries now. */
export type AppliedDateRange = {
  from: CalendarDay | null;
  to: CalendarDay | null;
  /** The list as it is, but with neither end set; a change adds the chosen ends to it. */
  baseHref: string;
  fromParam: string;
  toParam: string;
  /** The parameter saying how many rows are shown; a change starts over without it. */
  shownParam: string;
  /** The latest day either end may be. */
  today: CalendarDay;
};

export type AppliedDateFilterProps = AppliedDateRange & {
  className?: string | undefined;
};

// As the date fields hold them: empty for an end not set.
type DayRange = { from: string; to: string };

const EMPTY_RANGE: DayRange = { from: "", to: "" };

// Typing a day digit by digit changes the field several times; the list follows once typing pauses.
const TYPING_PAUSE_MS = 400;

const t = messages.applications.filters;

/** Applied from one day, to another, or between; each end may stay empty. */
export function AppliedDateFilter({
  from,
  to,
  baseHref,
  fromParam,
  toParam,
  shownParam,
  today,
  className,
}: AppliedDateFilterProps) {
  const isHydrated = useIsHydrated();
  const { range, changeRange, clearRange } = useRangeInUrl({
    from,
    to,
    baseHref,
    fromParam,
    toParam,
    shownParam,
  });
  const isAllTime = isSameRange(range, EMPTY_RANGE);

  function handleAllTimeClick() {
    clearRange();
  }

  return (
    <fieldset
      aria-label={t.appliedDate.label}
      disabled={!isHydrated}
      className={cn(
        "flex min-w-0 items-center gap-2 max-medium:grid max-medium:grid-cols-2 max-medium:gap-3",
        !isHydrated && AWAITING_HYDRATION_CLASS,
        className,
      )}
    >
      {/* Narrow: on a row of its own, the two days below, as on the dashboard. */}
      <button
        type="button"
        aria-pressed={isAllTime}
        onClick={handleAllTimeClick}
        className={cn(
          FILTER_CHIP_CLASS,
          isAllTime ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
          "max-medium:col-span-2 max-medium:justify-self-start",
        )}
      >
        {t.appliedDate.allTime}
      </button>
      <DayField
        label={t.appliedDate.from}
        value={range.from}
        max={range.to || today}
        onChange={(day) => changeRange({ from: day })}
      />
      <DayField
        label={t.appliedDate.to}
        value={range.to}
        min={range.from || undefined}
        max={today}
        onChange={(day) => changeRange({ to: day })}
      />
    </fieldset>
  );
}

type RangeInUrlOptions = Pick<
  AppliedDateRange,
  "from" | "to" | "baseHref" | "fromParam" | "toParam" | "shownParam"
>;

/**
 * The range the fields hold, sent to the URL once typing pauses. A change in
 * the URL that these fields did not send, such as "Clear filters" or the back
 * button, replaces it.
 */
function useRangeInUrl({ from, to, baseHref, fromParam, toParam, shownParam }: RangeInUrlOptions) {
  const router = useRouter();
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isPausedRef = useRef(false);
  const isAnnouncingRef = useRef(false);
  const carriedNow = { from: from ?? "", to: to ?? "" };
  const [range, setRange] = useState<DayRange>(carriedNow);
  // The range these fields last sent, and the one the URL carried at the last render.
  const [sent, setSent] = useState<DayRange>(carriedNow);
  const [carried, setCarried] = useState<DayRange>(carriedNow);
  if (!isSameRange(carriedNow, carried)) {
    setCarried(carriedNow);
    if (!isSameRange(carriedNow, sent)) {
      setSent(carriedNow);
      setRange(carriedNow);
    }
  }
  // The list as shown, and the one asked for by another control until it
  // arrives: a range sent meanwhile must keep that control's change.
  const shownListRef = useRef(baseHref);
  const askedListRef = useRef<URLSearchParams | null>(null);

  useEffect(() => {
    shownListRef.current = baseHref;
    askedListRef.current = null;
  }, [baseHref, from, to]);

  useEffect(() => () => clearTimeout(pauseTimerRef.current), []);

  function sendRange(nextRange: DayRange) {
    isPausedRef.current = false;
    const url = new URL(shownListRef.current, window.location.href);
    const params = new URLSearchParams(askedListRef.current ?? url.searchParams);
    for (const param of [fromParam, toParam, shownParam]) {
      params.delete(param);
    }
    if (nextRange.from !== "") {
      params.set(fromParam, nextRange.from);
    }
    if (nextRange.to !== "") {
      params.set(toParam, nextRange.to);
    }
    const query = params.toString();
    const href = query ? `${url.pathname}?${query}` : url.pathname;
    setSent(nextRange);
    isAnnouncingRef.current = true;
    announceAskedHref(href);
    isAnnouncingRef.current = false;
    router.push(href, { scroll: false });
  }

  function dropPausedChange(nextRange: DayRange) {
    clearTimeout(pauseTimerRef.current);
    isPausedRef.current = false;
    setSent(nextRange);
    setRange(nextRange);
  }

  useEffect(() => {
    const { pathname } = new URL(shownListRef.current, window.location.href);
    const readRange = (params: URLSearchParams) => ({
      from: params.get(fromParam) ?? "",
      to: params.get(toParam) ?? "",
    });

    function handleAsk(event: Event) {
      const href = isAnnouncingRef.current ? null : findAskedHref(event);
      const url = href === null ? null : new URL(href, window.location.href);
      if (url === null || url.origin !== window.location.origin || url.pathname !== pathname) {
        return;
      }
      askedListRef.current = url.searchParams;
      if (isStartingOver(event)) {
        dropPausedChange(readRange(url.searchParams));
      } else if (!isPausedRef.current && !isSameRange(sent, carried)) {
        // The link was built before the range sent last, so that range is
        // sent again, after the link's own navigation.
        pauseTimerRef.current = setTimeout(() => sendRange(sent));
      }
    }
    // Going back or forward cancels what was on its way; the address is already the new one.
    function handleHistoryMove() {
      const params = new URLSearchParams(window.location.search);
      askedListRef.current = window.location.pathname === pathname ? params : null;
      dropPausedChange(readRange(params));
    }
    document.addEventListener("click", handleAsk, true);
    document.addEventListener("change", handleAsk, true);
    document.addEventListener(ASKED_HREF_EVENT, handleAsk);
    window.addEventListener("popstate", handleHistoryMove);
    return () => {
      document.removeEventListener("click", handleAsk, true);
      document.removeEventListener("change", handleAsk, true);
      document.removeEventListener(ASKED_HREF_EVENT, handleAsk);
      window.removeEventListener("popstate", handleHistoryMove);
    };
  });

  function changeRange(changed: Partial<DayRange>) {
    const nextRange = { ...range, ...changed };
    setRange(nextRange);
    clearTimeout(pauseTimerRef.current);
    isPausedRef.current = true;
    pauseTimerRef.current = setTimeout(() => sendRange(nextRange), TYPING_PAUSE_MS);
  }

  // At once, dropping a change still waiting; nothing is sent when no end is set or on its way.
  function clearRange() {
    clearTimeout(pauseTimerRef.current);
    isPausedRef.current = false;
    setRange(EMPTY_RANGE);
    if (!isSameRange(sent, EMPTY_RANGE)) {
      sendRange(EMPTY_RANGE);
    }
  }

  return { range, changeRange, clearRange };
}

function isSameRange(a: DayRange, b: DayRange): boolean {
  return a.from === b.from && a.to === b.to;
}
