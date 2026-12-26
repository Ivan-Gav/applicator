"use client";

import { type Control, type FieldErrors, type UseFormRegister, useWatch } from "react-hook-form";
import type { JsonApplicationField, RejectedValue } from "@/domain/application/json";
import { type ContactPart, contactParts } from "@/domain/application/model";
import type { CreateApplication, CreateApplicationInput } from "@/domain/application/schema";
import { Field, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { messages } from "@/ui/messages";
import { hasContactInput } from "./application-form-values";
import { FormPanel } from "./FormPanel";
import { LeaveEmptyButton } from "./LeaveEmptyButton";
import { toPastedValueError, findRejectedWithin } from "./pasted-values";

const t = messages.applications.form.contact;
const pasteText = messages.applications.form.paste;

// Addresses and numbers read better in a fixed-width face.
const MONO_CLASS = "font-mono text-[13px] md:text-[13px]";

const inputPropsByPart = {
  name: { autoComplete: "off" },
  role: { autoComplete: "off" },
  email: { type: "email", inputMode: "email", autoComplete: "off", className: MONO_CLASS },
  phone: { type: "tel", inputMode: "tel", autoComplete: "off", className: MONO_CLASS },
  url: { type: "url", inputMode: "url", autoComplete: "off", className: MONO_CLASS },
} as const satisfies Record<ContactPart, object>;

export type ContactFieldsProps = {
  /** Watched here, not in the form, so that typing re-renders this panel only. */
  control: Control<CreateApplicationInput, unknown, CreateApplication>;
  register: UseFormRegister<CreateApplicationInput>;
  errors: FieldErrors<CreateApplicationInput>["contact"];
  /** Pasted values meant for the contact that fit no field, each shown where it was meant to go. */
  pasteRejected: readonly RejectedValue[];
  /** Accepts the marked fields empty. */
  onLeaveEmpty: (fields: readonly JsonApplicationField[]) => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function ContactFields({
  control,
  register,
  errors,
  pasteRejected,
  onLeaveEmpty,
  isOpen,
  onOpenChange,
}: ContactFieldsProps) {
  const contactInput = useWatch({ control, name: "contact" });
  const summary = t.summary(
    [contactInput?.name, contactInput?.role].filter(
      (part): part is string => typeof part === "string" && part.trim() !== "",
    ),
  );
  const pastedContact = pasteRejected.filter(({ field }) => field === "contact");

  return (
    <FormPanel
      title={t.title}
      summary={summary}
      isEmpty={!hasContactInput(contactInput)}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <div className="mt-3 grid gap-3.5 medium:grid-cols-2 wide:grid-cols-3">
        <FieldError
          className="col-span-full"
          errors={
            pastedContact.length > 0
              ? [{ message: pasteText.blockRejected }, ...pastedContact.map(toPastedValueError)]
              : []
          }
        />
        {pastedContact.length > 0 && (
          <div className="col-span-full">
            <LeaveEmptyButton field={t.title} onClick={() => onLeaveEmpty(["contact"])} />
          </div>
        )}
        {contactParts.map((part) => {
          const id = `contact-${part}`;
          const errorId = `${id}-error`;
          const pastedValues = findRejectedWithin(pasteRejected, `contact.${part}`);
          const isInvalid = errors?.[part] !== undefined || pastedValues.length > 0;
          return (
            <Field
              key={part}
              data-invalid={isInvalid ? true : undefined}
              className={part === "url" ? "medium:col-span-2" : undefined}
            >
              <FieldLabel htmlFor={id}>{t.labels[part]}</FieldLabel>
              <Input
                id={id}
                aria-invalid={isInvalid ? true : undefined}
                aria-describedby={isInvalid ? errorId : undefined}
                {...inputPropsByPart[part]}
                {...register(`contact.${part}`)}
              />
              <FieldError
                id={errorId}
                errors={
                  isInvalid
                    ? [{ message: t.errors[part] }, ...pastedValues.map(toPastedValueError)]
                    : []
                }
              />
              {pastedValues.length > 0 && (
                <LeaveEmptyButton
                  field={t.labels[part]}
                  onClick={() => onLeaveEmpty(pastedValues.map(({ field }) => field))}
                />
              )}
            </Field>
          );
        })}
      </div>
    </FormPanel>
  );
}
