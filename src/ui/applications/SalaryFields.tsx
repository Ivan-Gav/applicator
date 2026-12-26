"use client";

import { type Control, type FieldErrors, type UseFormRegister, useWatch } from "react-hook-form";
import type { JsonApplicationField, RejectedValue } from "@/domain/application/json";
import { salaryAmounts, salaryPeriods } from "@/domain/application/model";
import type { CreateApplication, CreateApplicationInput } from "@/domain/application/schema";
import { cn } from "@/lib/utils";
import { Field, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { messages } from "@/ui/messages";
import { hasSalaryInput } from "./application-form-values";
import { FormPanel } from "./FormPanel";
import { LeaveEmptyButton } from "./LeaveEmptyButton";
import { toPastedValueError, findRejectedWithin } from "./pasted-values";
import { formatAdvertisedSalary } from "./salary-text";

const t = messages.applications.form.salary;
const pasteText = messages.applications.form.paste;
const HINT_ID = "salary-hint";

// Digits become a number, blank becomes unknown; anything else stays text for
// the schema to reject.
function parseAmount(value: unknown) {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
}

type AriaPropsOptions = {
  isInvalid: boolean;
  errorId: string;
  hasHint?: boolean;
};

function buildAriaProps({ isInvalid, errorId, hasHint = false }: AriaPropsOptions) {
  const ids = [isInvalid ? errorId : undefined, hasHint ? HINT_ID : undefined].filter(Boolean);
  return {
    "aria-invalid": isInvalid ? true : undefined,
    "aria-describedby": ids.length > 0 ? ids.join(" ") : undefined,
  } as const;
}

export type SalaryFieldsProps = {
  /** Watched here, not in the form, so that typing re-renders this panel only. */
  control: Control<CreateApplicationInput, unknown, CreateApplication>;
  register: UseFormRegister<CreateApplicationInput>;
  errors: FieldErrors<CreateApplicationInput>["salary"];
  /** Pasted values meant for the salary that fit no field, each shown where it was meant to go. */
  pasteRejected: readonly RejectedValue[];
  /** Accepts the marked fields empty. */
  onLeaveEmpty: (fields: readonly JsonApplicationField[]) => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function SalaryFields({
  control,
  register,
  errors,
  pasteRejected,
  onLeaveEmpty,
  isOpen,
  onOpenChange,
}: SalaryFieldsProps) {
  const salaryInput = useWatch({ control, name: "salary" });
  const advertisedSalary = useWatch({
    control,
    name: ["salary.advertised.min", "salary.advertised.max", "salary.currency", "salary.period"],
  });
  const pastedSalary = pasteRejected.filter(({ field }) => field === "salary");
  const pastedCurrency = findPastedValues("currency");
  const pastedPeriod = findPastedValues("period");
  const isCurrencyInvalid = errors?.currency !== undefined || pastedCurrency.length > 0;
  const isPeriodInvalid = errors?.period !== undefined || pastedPeriod.length > 0;

  function findPastedValues(part: string) {
    return findRejectedWithin(pasteRejected, `salary.${part}`);
  }

  return (
    <FormPanel
      title={t.title}
      summary={formatAdvertisedSalary(advertisedSalary)}
      isSummaryMonospaced
      isEmpty={!hasSalaryInput(salaryInput)}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <div className="mt-3 flex flex-col gap-3">
        <p id={HINT_ID} className="text-[13px] text-muted-foreground">
          {t.hint}
        </p>
        <FieldError
          errors={
            pastedSalary.length > 0
              ? [{ message: pasteText.blockRejected }, ...pastedSalary.map(toPastedValueError)]
              : []
          }
        />
        {pastedSalary.length > 0 && (
          <LeaveEmptyButton field={t.title} onClick={() => onLeaveEmpty(["salary"])} />
        )}

        {/* A row per amount: its label, then the from and to boxes, which carry their own names.
            On narrow the label takes a line of its own; from and to stay side by side, as one range.
            On wide the amounts share one row, each with its errors under its own boxes. */}
        <div className="grid grid-cols-[7rem_1fr_1fr] gap-x-2.5 gap-y-2 max-medium:grid-cols-2 wide:grid-cols-[repeat(3,auto_minmax(0,1fr)_minmax(0,1fr))] wide:items-start">
          {salaryAmounts.map((amount, index) => {
            const pastedValues = findPastedValues(amount);
            const isInvalid = errors?.[amount] !== undefined || pastedValues.length > 0;
            const errorId = `salary-${amount}-error`;
            return (
              <div
                key={amount}
                className={cn(
                  "col-span-3 grid grid-cols-subgrid items-center gap-y-2 max-medium:col-span-2",
                  index > 0 && "wide:pl-4.5",
                )}
              >
                <span aria-hidden className="text-[13px] font-semibold max-medium:col-span-2">
                  {t.rows[amount]}
                </span>
                {(["min", "max"] as const).map((end) => (
                  <Input
                    key={end}
                    id={`salary-${amount}-${end}`}
                    aria-label={end === "min" ? t.amounts[amount].from : t.amounts[amount].to}
                    inputMode="numeric"
                    autoComplete="off"
                    className="font-mono"
                    {...buildAriaProps({ isInvalid, errorId, hasHint: true })}
                    {...register(`salary.${amount}.${end}`, {
                      setValueAs: parseAmount,
                      // The schema pins a reversed range to min, so a fixed max must recheck it.
                      deps: end === "max" ? `salary.${amount}.min` : undefined,
                    })}
                  />
                ))}
                {isInvalid && (
                  <FieldError
                    id={errorId}
                    className="col-span-full"
                    errors={[{ message: t.errors.amount }, ...pastedValues.map(toPastedValueError)]}
                  />
                )}
                {pastedValues.length > 0 && (
                  <div className="col-span-full">
                    <LeaveEmptyButton
                      field={t.rows[amount]}
                      onClick={() => onLeaveEmpty(pastedValues.map(({ field }) => field))}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-[7rem_1fr] gap-2.5 max-medium:grid-cols-1 wide:grid-cols-[7rem_16rem]">
          <Field data-invalid={isCurrencyInvalid ? true : undefined}>
            <FieldLabel htmlFor="salary-currency">{t.currency}</FieldLabel>
            <Input
              id="salary-currency"
              maxLength={3}
              autoComplete="off"
              className="font-mono uppercase"
              {...buildAriaProps({
                isInvalid: isCurrencyInvalid,
                errorId: "salary-currency-error",
              })}
              {...register("salary.currency")}
            />
            <FieldError
              id="salary-currency-error"
              errors={
                isCurrencyInvalid
                  ? [{ message: t.errors.currency }, ...pastedCurrency.map(toPastedValueError)]
                  : []
              }
            />
            {pastedCurrency.length > 0 && (
              <LeaveEmptyButton
                field={t.currency}
                onClick={() => onLeaveEmpty(["salary.currency"])}
              />
            )}
          </Field>

          <Field data-invalid={isPeriodInvalid ? true : undefined}>
            <FieldLabel htmlFor="salary-period">{t.period}</FieldLabel>
            <NativeSelect
              id="salary-period"
              className="w-full"
              {...buildAriaProps({ isInvalid: isPeriodInvalid, errorId: "salary-period-error" })}
              {...register("salary.period")}
            >
              {salaryPeriods.map((period) => (
                <NativeSelectOption key={period} value={period}>
                  {messages.applications.salary.period[period]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldError
              id="salary-period-error"
              errors={
                isPeriodInvalid
                  ? [{ message: t.errors.period }, ...pastedPeriod.map(toPastedValueError)]
                  : []
              }
            />
            {pastedPeriod.length > 0 && (
              <LeaveEmptyButton field={t.period} onClick={() => onLeaveEmpty(["salary.period"])} />
            )}
          </Field>
        </div>
      </div>
    </FormPanel>
  );
}
