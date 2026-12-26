"use client";

import type { ReactNode } from "react";
import type { JsonApplicationField, RejectedValue } from "@/domain/application/json";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/ui/kit/field";
import { messages } from "@/ui/messages";
import type { ApplicationFormField } from "./application-form-fields";
import { LeaveEmptyButton } from "./LeaveEmptyButton";
import { toPastedValueError } from "./pasted-values";

const t = messages.applications.form;

export type LabelledFieldProps = {
  /** Also the control's id; the hint and the error take `<field>-hint` and `<field>-error`. */
  field: ApplicationFormField;
  isInvalid: boolean;
  /** Values pasted into this field that it rejected. */
  pastedValues: readonly RejectedValue[];
  hint?: string;
  /** Accepts the field empty, dropping its pasted values. */
  onLeaveEmpty: (fields: readonly JsonApplicationField[]) => void;
  /** Its place in the grid. */
  className?: string;
  /** The control. */
  children: ReactNode;
};

/**
 * One field of the application form: label, control, hint, then this form's own
 * wording of what is wrong, never the schema's message, and what was pasted.
 */
export function LabelledField({
  field,
  isInvalid,
  pastedValues,
  hint,
  onLeaveEmpty,
  className,
  children,
}: LabelledFieldProps) {
  return (
    <Field data-invalid={isInvalid ? true : undefined} className={className}>
      <FieldLabel htmlFor={field}>{t.labels[field]}</FieldLabel>
      {children}
      {hint !== undefined && <FieldDescription id={`${field}-hint`}>{hint}</FieldDescription>}
      <FieldError
        id={`${field}-error`}
        errors={
          isInvalid ? [{ message: t.errors[field] }, ...pastedValues.map(toPastedValueError)] : []
        }
      />
      {pastedValues.length > 0 && (
        <LeaveEmptyButton field={t.labels[field]} onClick={() => onLeaveEmpty([field])} />
      )}
    </Field>
  );
}
