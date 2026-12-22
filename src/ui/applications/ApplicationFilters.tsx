"use client";

import Link from "next/link";
import { ChevronDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LONG_WAIT_DAYS } from "@/domain/application/list";
import type { ApplicationStatus } from "@/domain/application/model";
import { cn } from "@/lib/utils";
import { buildAskedHrefProps, startsOverProps } from "@/ui/asked-href";
import { FilterChip, type FilterToggle } from "@/ui/FilterChip";
import { FILTER_CHIP_CLASS, FILTER_CHIP_OFF_CLASS, FILTER_CHIP_ON_CLASS } from "@/ui/filter-chip";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { useMenuContainer } from "@/ui/hooks/use-menu-container";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/ui/kit/dropdown-menu";
import { messages } from "@/ui/messages";
import { AppliedDateFilter, type AppliedDateRange } from "./AppliedDateFilter";
import { StatusSwatch } from "./StatusSwatch";

export type StatusFilter = FilterToggle & {
  status: ApplicationStatus;
};

/** A city or a country, as the view's applications spell it. */
export type PlaceFilter = FilterToggle & {
  name: string;
};

export type ApplicationFiltersProps = {
  /** One per status the view holds, in process order. */
  statuses: readonly StatusFilter[];
  /** Null while no application of the view waits long, and the filter is off. */
  waitingLong: FilterToggle | null;
  /** The cities of the view's own applications; null while none has a city, and none is on. */
  cities: readonly PlaceFilter[] | null;
  /** The countries of the view's own applications; null while none has a country, and none is on. */
  countries: readonly PlaceFilter[] | null;
  appliedDate: AppliedDateRange;
  /** The list without any filter; null while none is on. */
  clearHref: string | null;
};

const t = messages.applications;

export function ApplicationFilters({
  statuses,
  waitingLong,
  cities,
  countries,
  appliedDate,
  clearHref,
}: ApplicationFiltersProps) {
  return (
    <div role="group" aria-label={t.filters.label} className="flex flex-wrap items-center gap-2">
      {statuses.map(({ status, count, isOn, href }) => (
        <FilterChip key={status} isOn={isOn} href={href} count={count}>
          <StatusSwatch status={status} />
          {t.status[status]}
        </FilterChip>
      ))}
      {waitingLong !== null && (
        <>
          <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
          <FilterChip {...waitingLong}>{t.filters.waitingLong(LONG_WAIT_DAYS)}</FilterChip>
        </>
      )}
      {(cities !== null || countries !== null) && (
        <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
      )}
      {cities !== null && <PlaceMenu places={cities} buildLabel={t.filters.cities} />}
      {countries !== null && <PlaceMenu places={countries} buildLabel={t.filters.countries} />}
      <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border max-medium:hidden" />
      <AppliedDateFilter {...appliedDate} className="max-medium:basis-full" />
      {clearHref !== null && (
        <Link
          href={clearHref}
          {...startsOverProps}
          scroll={false}
          className="ml-1 inline-flex shrink-0 items-center text-[13px] whitespace-nowrap text-muted-foreground underline underline-offset-4 hover:text-foreground max-wide:min-h-11"
        >
          {t.filters.clear}
        </Link>
      )}
    </div>
  );
}

/** Several places may be on at once; the menu stays open while they are switched. */
type PlaceMenuProps = {
  places: readonly PlaceFilter[];
  /** The menu's button, naming the places on. */
  buildLabel: (chosen: readonly string[]) => string;
};

function PlaceMenu({ places, buildLabel }: PlaceMenuProps) {
  const router = useRouter();
  const isHydrated = useIsHydrated();
  const { menuContainer, triggerRef } = useMenuContainer();
  const chosenPlaces = places.filter(({ isOn }) => isOn).map(({ name }) => name);
  // Each href holds the places on now, so the next switch waits for the list this one leads to.
  const [isSwitching, startSwitching] = useTransition();

  function handlePlaceSelect(event: Event, href: string) {
    event.preventDefault();
    startSwitching(() => router.push(href, { scroll: false }));
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild disabled={!isHydrated}>
        <button
          ref={triggerRef}
          type="button"
          className={cn(
            FILTER_CHIP_CLASS,
            chosenPlaces.length > 0 ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
            !isHydrated && AWAITING_HYDRATION_CLASS,
          )}
        >
          {buildLabel(chosenPlaces)}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent container={menuContainer} className="w-auto min-w-48">
        {places.map(({ name, count, isOn, href }) => (
          <DropdownMenuCheckboxItem
            key={name}
            checked={isOn}
            disabled={isSwitching}
            {...buildAskedHrefProps(href)}
            onSelect={(event) => handlePlaceSelect(event, href)}
          >
            {name} <span className="ml-auto font-mono text-xs text-muted-foreground">{count}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
