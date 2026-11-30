"use client";

import type { AriaAttributes, Ref } from "react";
import type { CityMatch } from "@/domain/city/model";
import { cityMatchesSchema } from "@/domain/city/schema";
import { describePlace } from "@/domain/city/search";
import { messages } from "@/ui/messages";
import { SuggestionField, type SuggestionSearch } from "@/ui/SuggestionField";

const t = messages.applications.form.city;

export type CityFieldProps = {
  id: string;
  ref?: Ref<HTMLInputElement>;
  /** The city the form holds, "" for none. */
  value: string;
  /** Answers with CityMatch[]. */
  search: SuggestionSearch;
  /** The text changed by typing. */
  onChange: (city: string) => void;
  /** A suggestion was picked. */
  onPick: (city: string, country: string) => void;
  onBlur?: () => void;
} & Pick<AriaAttributes, "aria-invalid" | "aria-describedby">;

const parseMatches = (answer: unknown) => cityMatchesSchema.parse(answer);

/**
 * A text field that suggests cities of the reference list as one types. Any
 * text is accepted; picking a suggestion also fills in its country.
 */
export function CityField({ onPick, ...fieldProps }: CityFieldProps) {
  function handlePick({ name, country }: CityMatch) {
    onPick(name, country);
  }

  return (
    <SuggestionField<CityMatch>
      {...fieldProps}
      parse={parseMatches}
      getKey={(match) => match.id}
      listLabel={t.matches}
      formatAnnouncement={t.found}
      onPick={handlePick}
      renderSuggestion={(match, shownWith) => (
        <CitySuggestion match={match} shownWith={shownWith} />
      )}
    />
  );
}

type CitySuggestionProps = {
  match: CityMatch;
  shownWith: readonly CityMatch[];
};

function CitySuggestion({ match, shownWith }: CitySuggestionProps) {
  const { name, matchedName } = match;

  return (
    <>
      <span className="font-medium">{t.option(name, matchedName)}</span>
      <span className="sr-only">,</span>{" "}
      <span className="block text-xs text-muted-foreground">
        {t.place(describePlace(match, shownWith))}
      </span>
    </>
  );
}
