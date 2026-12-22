"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ASKED_HREF_EVENT, findAskedHref, isStartingOver } from "./asked-href";
import { SearchIcon } from "@/ui/icons/SearchIcon";
import { Input } from "@/ui/kit/input";

/** Where a list searches, and what it searches for now. */
export type ListSearchQuery = {
  /** The list's path; the search is a GET request to it. */
  action: string;
  /** The search parameter's name. */
  name: string;
  /** The search the URL carries now. */
  value: string;
  /** The rest of the list's state, sent along so a search keeps it. */
  hiddenFields: ReadonlyArray<readonly [string, string]>;
  /** The parameter saying how many rows are shown; a search starts over without it. */
  shownParam: string;
};

export type ListSearchProps = ListSearchQuery & {
  /** The field's accessible name. */
  label: string;
  placeholder: string;
};

const TYPING_PAUSE_MS = 300;

/**
 * Searches a list as one types, after a pause, or at once on Enter. Without
 * script it is a plain GET form.
 */
export function ListSearch({
  action,
  name,
  value: search,
  hiddenFields,
  shownParam,
  label,
  placeholder,
}: ListSearchProps) {
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState(search);
  // The search this field last sent, and the one the URL carried at the last render.
  const [sent, setSent] = useState(search);
  const [carried, setCarried] = useState(search);
  // A change in the URL that this field did not send came from elsewhere, such
  // as "Clear filters" or the back button, and replaces the text.
  if (search !== carried) {
    setCarried(search);
    if (search !== sent) {
      setSent(search);
      setValue(search);
    }
  }
  const isBlank = value.trim() === "";
  // The list asked for by another control, until it arrives: a search started
  // meanwhile must keep its order and filters, not those still on the page.
  const askedListRef = useRef<URLSearchParams | null>(null);
  const shownList = JSON.stringify([search, hiddenFields]);

  useEffect(() => () => clearTimeout(pauseTimerRef.current), []);

  useEffect(() => {
    askedListRef.current = null;
  }, [shownList]);

  useEffect(() => {
    function handleAsk(event: Event) {
      const href = findAskedHref(event);
      const url = href === null ? null : new URL(href, window.location.href);
      if (url === null || url.origin !== window.location.origin || url.pathname !== action) {
        return;
      }
      askedListRef.current = url.searchParams;
      if (isStartingOver(event)) {
        clearTimeout(pauseTimerRef.current);
        const askedSearch = url.searchParams.get(name) ?? "";
        setSent(askedSearch);
        setValue(askedSearch);
      } else if (sent.trim() !== search.trim()) {
        // The link was built before the search sent last, so that search is
        // sent again, after the link's own navigation.
        clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = setTimeout(() => formRef.current?.requestSubmit());
      }
    }
    // Going back or forward cancels what was on its way; the address is already the new one.
    function handleHistoryMove() {
      const { pathname, search: query } = window.location;
      askedListRef.current = pathname === action ? new URLSearchParams(query) : null;
      setSent(search);
      setValue((current) => (current === sent ? search : current));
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
  }, [action, name, search, sent]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearTimeout(pauseTimerRef.current);
    setSent(isBlank ? "" : value);
    const otherFields = askedListRef.current ?? hiddenFields;
    const fields = [...otherFields].filter(([field]) => field !== name && field !== shownParam);
    const query = new URLSearchParams(
      isBlank
        ? fields.map(([field, text]) => [field, text])
        : [[name, value], ...fields.map(([field, text]) => [field, text])],
    ).toString();
    router.replace(query ? `${action}?${query}` : action, { scroll: false });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setValue(event.target.value);
    clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => formRef.current?.requestSubmit(), TYPING_PAUSE_MS);
  }

  return (
    <form ref={formRef} role="search" action={action} method="get" onSubmit={handleSubmit}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.75 size-3.75 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          type="search"
          // A blank search stays out of the URL.
          name={isBlank ? undefined : name}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          className="h-9 rounded-[3px] bg-card pr-3 pl-8.5 text-base max-wide:h-11 medium:text-sm dark:bg-card"
          onChange={handleChange}
        />
      </div>
      {hiddenFields.map(([field, fieldValue]) => (
        // A parameter may repeat, such as one per city.
        <input key={`${field}=${fieldValue}`} type="hidden" name={field} value={fieldValue} />
      ))}
    </form>
  );
}
