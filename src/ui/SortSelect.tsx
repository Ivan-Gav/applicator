"use client";

import { useRouter } from "next/navigation";
import type { ChangeEvent } from "react";
import type { SortDirection } from "@/lib/sort-direction";
import { buildAskedHrefProps } from "@/ui/asked-href";
import { useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";

/**
 * One order a list can be put in, and the list in that order. Built beside the
 * column headers' links, from the same path, so both write the same parameters.
 */
export type SortOption<TSort extends string> = {
  sort: TSort;
  direction: SortDirection;
  href: string;
  isSelected: boolean;
};

export type SortSelectProps<TSort extends string> = {
  label: string;
  options: readonly (SortOption<TSort> & { label: string })[];
};

function toValue({ sort, direction }: { sort: string; direction: SortDirection }): string {
  return `${sort}:${direction}`;
}

/** Orders a list where its column headers are not shown: the narrow list's cards. */
export function SortSelect<TSort extends string>({ label, options }: SortSelectProps<TSort>) {
  const router = useRouter();
  const isHydrated = useIsHydrated();
  const selected = options.find(({ isSelected }) => isSelected);

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const option = options.find((candidate) => toValue(candidate) === event.target.value);
    if (option !== undefined) {
      router.push(option.href, { scroll: false });
    }
  }

  return (
    <NativeSelect
      aria-label={label}
      value={selected === undefined ? undefined : toValue(selected)}
      disabled={!isHydrated}
      onChange={handleChange}
      // Disabled only until hydration, so without the faded look of a disabled select.
      className="w-full min-w-0 has-[select:disabled]:opacity-100 [&>select]:h-11 [&>select]:text-base medium:[&>select]:text-sm"
    >
      {options.map((option) => (
        <NativeSelectOption
          key={toValue(option)}
          value={toValue(option)}
          {...buildAskedHrefProps(option.href)}
        >
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
