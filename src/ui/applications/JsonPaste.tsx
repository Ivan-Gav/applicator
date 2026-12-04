"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  type ApplicationJsonReading,
  type JsonReadOutcome,
  readApplicationJson,
} from "@/domain/application/json";
import { Button } from "@/ui/kit/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/ui/kit/field";
import { Textarea } from "@/ui/kit/textarea";
import { messages } from "@/ui/messages";
import { FormPanel } from "./FormPanel";

const t = messages.applications.form.paste;
const exampleText = t.example;
const FIELD_ID = "application-json";
const HINT_ID = `${FIELD_ID}-hint`;
const ERROR_ID = `${FIELD_ID}-error`;
const EXAMPLE_JSON = JSON.stringify(exampleText.value, null, 2);
const EXAMPLE_HREF = `data:application/json;charset=utf-8,${encodeURIComponent(EXAMPLE_JSON)}`;
const LINK_LIKE_CLASS = "h-auto px-0 text-[13px]";

async function copyExample() {
  try {
    await navigator.clipboard.writeText(EXAMPLE_JSON);
    toast.success(exampleText.copied);
  } catch {
    // No clipboard outside a secure context, or permission refused.
    toast.error(exampleText.copyFailed);
  }
}

export type JsonPasteProps = {
  /** Receives what the pasted object yields; never called for text that is not one object. */
  onRead: (reading: ApplicationJsonReading) => void;
  /** Where the format is described. */
  formatHref: string;
};

export function JsonPaste({ onRead, formatHref }: JsonPasteProps) {
  const [text, setText] = useState("");
  const [outcome, setOutcome] = useState<JsonReadOutcome | null>(null);
  const failure = outcome?.isOk === false ? outcome.failure : null;
  const hasFailure = failure !== null;
  const reading = outcome?.isOk ? outcome.reading : null;

  function handleFillInClick() {
    const nextOutcome = readApplicationJson(text);
    setOutcome(nextOutcome);
    if (nextOutcome.isOk) {
      onRead(nextOutcome.reading);
    }
  }

  return (
    <FormPanel title={t.title}>
      <div className="mt-3 flex flex-col gap-3">
        <p className="flex flex-wrap items-center gap-2 text-[13px]">
          <span>{exampleText.label}</span>
          <Button
            type="button"
            variant="link"
            size="xs"
            className={LINK_LIKE_CLASS}
            aria-label={exampleText.copyLabel}
            onClick={() => void copyExample()}
          >
            {exampleText.copy}
          </Button>
          <span aria-hidden>|</span>
          <Button asChild variant="link" size="xs" className={LINK_LIKE_CLASS}>
            <a
              href={EXAMPLE_HREF}
              download={exampleText.fileName}
              aria-label={exampleText.downloadLabel}
            >
              {exampleText.download}
            </a>
          </Button>
        </p>
        <Field data-invalid={hasFailure ? true : undefined}>
          <FieldLabel htmlFor={FIELD_ID}>{t.label}</FieldLabel>
          <Textarea
            id={FIELD_ID}
            rows={6}
            spellCheck={false}
            className="font-mono text-[13px] md:text-[13px]"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={hasFailure ? true : undefined}
            aria-describedby={hasFailure ? `${ERROR_ID} ${HINT_ID}` : HINT_ID}
          />
          <FieldDescription id={HINT_ID}>
            {t.hint}{" "}
            <a href={formatHref} target="_blank" rel="noreferrer">
              {t.format}
            </a>
          </FieldDescription>
          <FieldError
            id={ERROR_ID}
            errors={failure === null ? [] : [{ message: t.failure[failure] }]}
          />
        </Field>
        <div>
          <Button type="button" variant="outline" onClick={handleFillInClick}>
            {t.apply}
          </Button>
        </div>
        <div role="status" className="flex flex-col gap-1 text-[13px]">
          {reading !== null && <ReadingSummary reading={reading} />}
        </div>
      </div>
    </FormPanel>
  );
}

type ReadingSummaryProps = {
  reading: ApplicationJsonReading;
};

function ReadingSummary({ reading }: ReadingSummaryProps) {
  const { rejected, unknownKeys } = reading;

  return (
    <>
      <p>{rejected.length > 0 ? t.rejected(rejected.length) : t.filled}</p>
      {unknownKeys.length > 0 && <p>{t.unknownKeys(unknownKeys)}</p>}
    </>
  );
}
