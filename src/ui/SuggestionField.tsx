"use client";

import {
  type AriaAttributes,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/ui/kit/input";

const TYPING_PAUSE_MS = 200;
const stepByKey: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export type SuggestionSearch = {
  /** Where suggestions are searched: a GET request answering with a JSON list. */
  action: string;
  /** The search parameter's name. */
  name: string;
};

export type SuggestionFieldProps<TSuggestion> = {
  id: string;
  ref?: Ref<HTMLInputElement>;
  /** The text the form holds, "" for none. */
  value: string;
  search: SuggestionSearch;
  /** The search's answer as suggestions; throws on any other shape. */
  parse: (answer: unknown) => TSuggestion[];
  /** Unique among the suggestions of one answer. */
  getKey: (suggestion: TSuggestion) => string | number;
  /** One suggestion as listed, beside the others shown with it. */
  renderSuggestion: (suggestion: TSuggestion, shownWith: readonly TSuggestion[]) => ReactNode;
  /** The suggestion list's accessible name. */
  listLabel: string;
  /** Read out when suggestions arrive. */
  formatAnnouncement: (count: number) => string;
  /**
   * Whether a click or ArrowDown opens the suggestions of a blank search, as a
   * select would, and emptying the text shows them again.
   */
  shouldListOnOpen?: boolean;
  /** The text changed by typing. */
  onChange: (text: string) => void;
  /** A suggestion was picked. */
  onPick: (suggestion: TSuggestion) => void;
  onBlur?: () => void;
} & Pick<AriaAttributes, "aria-invalid" | "aria-describedby">;

/** A text field that suggests values from a search as one types. Any text is accepted. */
export function SuggestionField<TSuggestion>({
  id,
  ref,
  value,
  search,
  parse,
  getKey,
  renderSuggestion,
  listLabel,
  formatAnnouncement,
  shouldListOnOpen = false,
  onChange,
  onPick,
  onBlur,
  ...ariaAttributes
}: SuggestionFieldProps<TSuggestion>) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<TSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const requestRef = useRef<AbortController>(undefined);
  const isExpanded = suggestions.length > 0;

  useEffect(
    () => () => {
      clearTimeout(pauseTimerRef.current);
      requestRef.current?.abort();
    },
    [],
  );

  // Drops the search under way and the suggestions shown.
  function closeSuggestions() {
    clearTimeout(pauseTimerRef.current);
    requestRef.current?.abort();
    setSuggestions([]);
  }

  async function fetchSuggestions(query: string) {
    const controller = new AbortController();
    requestRef.current = controller;
    try {
      const url = new URL(search.action, window.location.href);
      url.searchParams.set(search.name, query);
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Suggestion search answered ${response.status}`);
      }
      setSuggestions(parse(await response.json()));
      setActiveIndex(0);
    } catch {
      // Suggestions only help; without them the typed text stands.
    }
  }

  // Lists the suggestions of a blank search, whatever the text.
  function openSuggestions() {
    if (shouldListOnOpen && !isExpanded) {
      closeSuggestions();
      void fetchSuggestions("");
    }
  }

  function pickSuggestion(suggestion: TSuggestion) {
    closeSuggestions();
    onPick(suggestion);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const text = event.target.value;
    onChange(text);
    closeSuggestions();
    const query = text.trim();
    if (query !== "" || shouldListOnOpen) {
      pauseTimerRef.current = setTimeout(() => void fetchSuggestions(query), TYPING_PAUSE_MS);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const step = stepByKey[event.key];
    const highlightedSuggestion = suggestions[activeIndex];
    if (event.key === "ArrowDown" && shouldListOnOpen && !isExpanded) {
      event.preventDefault();
      openSuggestions();
    } else if (step !== undefined && isExpanded) {
      event.preventDefault();
      setActiveIndex((activeIndex + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" && highlightedSuggestion !== undefined) {
      // Picks instead of submitting the form.
      event.preventDefault();
      pickSuggestion(highlightedSuggestion);
    } else if (event.key === "Escape" && isExpanded) {
      event.preventDefault();
      closeSuggestions();
    }
  }

  function handleClick() {
    openSuggestions();
  }

  function handleBlur() {
    closeSuggestions();
    onBlur?.();
  }

  // The input keeps focus and the keyboard; a click on a suggestion only picks.
  function handleSuggestionMouseDown(event: MouseEvent<HTMLLIElement>) {
    event.preventDefault();
  }

  return (
    <div className="relative">
      <Input
        id={id}
        ref={ref}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={listId}
        aria-activedescendant={isExpanded ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onClick={handleClick}
        onBlur={handleBlur}
        {...ariaAttributes}
      />
      <p aria-live="polite" className="sr-only">
        {isExpanded ? formatAnnouncement(suggestions.length) : ""}
      </p>
      <ul
        id={listId}
        role="listbox"
        aria-label={listLabel}
        hidden={!isExpanded}
        className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-[3px] border bg-popover p-1 text-sm text-popover-foreground shadow-md"
      >
        {suggestions.map((suggestion, index) => (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <li
            key={getKey(suggestion)}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            onMouseDown={handleSuggestionMouseDown}
            onClick={() => pickSuggestion(suggestion)}
            className={cn(
              "cursor-default rounded-xs px-2 py-1.5",
              index === activeIndex && "bg-accent text-accent-foreground",
            )}
          >
            {renderSuggestion(suggestion, suggestions)}
          </li>
        ))}
      </ul>
    </div>
  );
}
