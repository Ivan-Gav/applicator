"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { isSameAttachmentList, attachDocument } from "@/domain/application/attachments";
import type {
  ApplicationJsonReading,
  JsonApplicationField,
  RejectedValue,
} from "@/domain/application/json";
import {
  type Application,
  type AttachedVersion,
  applicationStatuses,
  channels,
  seniorities,
  workModes,
} from "@/domain/application/model";
import {
  applicationFieldsSchema,
  type ApplicationRejection,
  type CreateApplication,
  type CreateApplicationInput,
  createApplicationSchema,
} from "@/domain/application/schema";
import { blankToNull } from "@/lib/blank-to-null";
import { toLocalDay, getStartOfLocalDay } from "@/lib/date";
import { cn } from "@/lib/utils";
import type { UploadDocument } from "@/ui/documents/upload-document";
import { FailureAlert } from "@/ui/FailureAlert";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { Button } from "@/ui/kit/button";
import { Input } from "@/ui/kit/input";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { Textarea } from "@/ui/kit/textarea";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import type { SuggestionSearch } from "@/ui/SuggestionField";
import {
  type ApplicationFormField,
  isApplicationFormField,
  isSalaryFormField,
} from "./application-form-fields";
import {
  toApplicationFormValues,
  jsonReadingToFormValues,
  hasContact,
  hasSalary,
} from "./application-form-values";
import type { AttachableDocument } from "./attachable-documents";
import { CityField } from "./CityField";
import { ContactFields } from "./ContactFields";
import { DocumentsPanel } from "./DocumentsPanel";
import { FormActions } from "./FormActions";
import { JobDescriptionPanel } from "./JobDescriptionPanel";
import { JsonPaste } from "./JsonPaste";
import { LabelledField } from "./LabelledField";
import {
  isFieldAffected,
  findFirstPastedValueControl,
  getPastedValueControl,
  findRejectedWithin,
} from "./pasted-values";
import { SalaryFields } from "./SalaryFields";
import { SourceField } from "./SourceField";
import { JobDescriptionView } from "./job-description-view";

const t = messages.applications.form;
// Web addresses read better in a fixed-width face.
const MONO_CLASS = "font-mono text-[13px] md:text-[13px]";
// On narrow the two share the row equally; a label too long for half of it wraps.
const ACTION_BUTTON_CLASS =
  "rounded-[3px] px-3.5 font-semibold max-wide:h-11 max-medium:h-auto max-medium:min-h-11 max-medium:w-full max-medium:px-2 max-medium:py-1 max-medium:text-center max-medium:whitespace-normal";

const noAttachments: readonly AttachedVersion[] = [];

// The picked day starts in the browser's time zone. What is not a real day
// stays a string, for the schema to reject.
function dayToInstant(value: unknown) {
  if (value === "") {
    return null;
  }
  if (typeof value === "string") {
    return getStartOfLocalDay(value) ?? value;
  }
  return value;
}

// What the date input shows for the form value: a picked day, or text the schema will reject.
function toDayInputValue(value: unknown): string {
  if (value instanceof Date) {
    return toLocalDay(value);
  }
  return typeof value === "string" ? value : "";
}

// The save button is always on screen; the failure at the form's foot may not be.
function scrollToFailure(failure: HTMLDivElement | null) {
  failure?.scrollIntoView?.({ block: "nearest" });
}

type AriaPropsOptions = {
  hasHint?: boolean;
};

type SubmitLabelOptions = {
  isPending: boolean;
  isEditing: boolean;
};

function getSubmitLabel({ isPending, isEditing }: SubmitLabelOptions): string {
  if (isPending) {
    return t.saving;
  }
  return isEditing ? t.saveChanges : t.submit;
}

/**
 * Stores a new application with the ids of the versions to attach, in list
 * order; on success it navigates away. Resolves with the rejected fields.
 */
export type CreateApplicationAction = (
  input: CreateApplication,
  attachedVersionIds: string[],
) => Promise<ApplicationRejection>;

export type ApplicationEdit = Omit<CreateApplication, "jobDescription"> &
  Partial<Pick<CreateApplication, "jobDescription">>;

/**
 * Saves an edit; resolves with the rejected fields, none once saved. The job
 * description and the attached versions are left out when the form did not
 * change them, and stay as stored: either may have been written elsewhere since
 * the page was loaded.
 */
export type UpdateApplicationAction = (
  id: string,
  input: ApplicationEdit,
  attachedVersionIds: string[] | undefined,
) => Promise<ApplicationRejection>;

/** Without an application the form creates a new one; given one, it edits it. */
export type ApplicationFormTarget =
  | { application?: undefined; create: CreateApplicationAction }
  | { application: Application; update: UpdateApplicationAction };

export type ApplicationFormProps = ApplicationFormTarget & {
  backHref: string;
  /** Where the city field looks cities up. */
  citySearch: SuggestionSearch;
  /** Where the source field looks sources up. */
  sourceSearch: SuggestionSearch;
  /** Where the JSON format is described; a new application given one can be filled in from JSON. */
  jsonFormatHref?: string;
  /** Every document of the user, newest upload first, to attach. */
  documents: readonly AttachableDocument[];
  /** The versions the application has attached, as stored. */
  attached?: readonly AttachedVersion[];
  /** Stores a new document, which is then attached. */
  uploadDocument: UploadDocument;
};

export function ApplicationForm({
  backHref,
  citySearch,
  sourceSearch,
  jsonFormatHref,
  documents,
  attached: storedAttachments = noAttachments,
  uploadDocument,
  ...target
}: ApplicationFormProps) {
  const { application } = target;
  const isEditing = application !== undefined;
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const isHydrated = useIsHydrated();
  const saveExplanation = useReadOnlyExplanation();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setFocus,
    setError,
    getValues,
    reset,
    resetField,
    subscribe,
    formState: { errors, isSubmitting, isDirty, dirtyFields, isSubmitted },
  } = useForm<CreateApplicationInput, unknown, CreateApplication>({
    // An edit neither shows nor saves status and applied date, so it does not check them together.
    resolver: zodResolver(isEditing ? applicationFieldsSchema : createApplicationSchema),
    defaultValues: toApplicationFormValues(application),
  });
  const [isSalaryOpen, setIsSalaryOpen] = useState(
    application !== undefined && hasSalary(application.salary),
  );
  const [isContactOpen, setIsContactOpen] = useState(
    application !== undefined && hasContact(application.contact),
  );
  // Closed when the page opens, whatever it holds: a description can be very long.
  const [isJobDescriptionOpen, setIsJobDescriptionOpen] = useState(false);
  const [jobDescriptionView, setJobDescriptionView] = useState<JobDescriptionView>(
    application?.jobDescription ? JobDescriptionView.Read : JobDescriptionView.Edit,
  );
  // Pasted values that fit no field; each is shown until its field is changed.
  const [pasteRejected, setPasteRejected] = useState<readonly RejectedValue[]>([]);
  // Whether a save was refused for the marks; said only while some remain.
  const [isPasteBlocked, setIsPasteBlocked] = useState(false);
  // Attachments are form state like the fields: stored only by saving.
  const [attachments, setAttachments] = useState(storedAttachments);
  const [savedAttachments, setSavedAttachments] = useState(storedAttachments);
  const hasAttachmentChanges = !isSameAttachmentList(attachments, savedAttachments);
  // The stored attachments as the page last passed them; a refresh may bring others.
  const [lastStoredAttachments, setLastStoredAttachments] = useState(storedAttachments);
  // A document uploaded from the panel, attached once the refreshed page lists it.
  const [awaitedUpload, setAwaitedUpload] = useState<string | null>(null);
  const uploadedDocument =
    awaitedUpload === null ? undefined : documents.find(({ id }) => id === awaitedUpload);
  if (storedAttachments !== lastStoredAttachments) {
    setLastStoredAttachments(storedAttachments);
    setSavedAttachments(storedAttachments);
    if (!hasAttachmentChanges) {
      setAttachments(storedAttachments);
    }
  } else if (uploadedDocument !== undefined) {
    setAwaitedUpload(null);
    setAttachments(attachDocument(attachments, uploadedDocument));
  }
  const jobDescription = useWatch({ control, name: "jobDescription" });

  const isPending = isSaving || isSubmitting;
  // An edit with nothing changed has nothing to save.
  const isUnchanged = isEditing && !isDirty && !hasAttachmentChanges;
  const salaryPasteRejected = findRejectedWithin(pasteRejected, "salary");
  const contactPasteRejected = findRejectedWithin(pasteRejected, "contact");
  const isSalaryShown =
    isSalaryOpen || errors.salary !== undefined || salaryPasteRejected.length > 0;
  const isContactShown =
    isContactOpen || errors.contact !== undefined || contactPasteRejected.length > 0;
  const isJobDescriptionInvalid = errors.jobDescription !== undefined;
  const jobDescriptionPasteRejected = pasteRejected.filter(
    ({ field }) => field === "jobDescription",
  );
  const isJobDescriptionShown =
    isJobDescriptionOpen || isJobDescriptionInvalid || jobDescriptionPasteRejected.length > 0;
  const storedDescription = application?.jobDescription ?? "";
  // The stored description the field was last set to.
  const syncedDescriptionRef = useRef(storedDescription);
  const isDescriptionChanged = dirtyFields.jobDescription === true;

  // A refresh may bring a description written elsewhere; an unchanged field takes it over.
  // Not during a save, which ends by making the submitted values the baseline.
  useEffect(() => {
    if (isSaving || isDescriptionChanged || syncedDescriptionRef.current === storedDescription) {
      return;
    }
    syncedDescriptionRef.current = storedDescription;
    // resetField ignores an unregistered field, and no textarea registers it while it is read.
    register("jobDescription");
    resetField("jobDescription", { defaultValue: storedDescription });
  }, [storedDescription, isDescriptionChanged, isSaving, register, resetField]);

  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: ({ name }) => {
        if (name !== undefined) {
          // The same array when nothing goes, so a keystroke re-renders nothing.
          setPasteRejected((rejected) => {
            const kept = rejected.filter(({ field }) => !isFieldAffected(name, field));
            return kept.length === rejected.length ? rejected : kept;
          });
        }
      },
    });
  }, [subscribe]);

  function getPastedValues(field: ApplicationFormField): RejectedValue[] {
    return pasteRejected.filter((rejection) => rejection.field === field);
  }

  function isFieldInvalid(field: ApplicationFormField): boolean {
    return errors[field] !== undefined || getPastedValues(field).length > 0;
  }

  function getFieldState(field: ApplicationFormField) {
    return { isInvalid: isFieldInvalid(field), pastedValues: getPastedValues(field) };
  }

  function getAriaProps(field: ApplicationFormField, { hasHint = false }: AriaPropsOptions = {}) {
    const isInvalid = isFieldInvalid(field);
    const ids = [isInvalid ? `${field}-error` : undefined, hasHint ? `${field}-hint` : undefined];
    const describedBy = ids.filter(Boolean).join(" ");
    return {
      "aria-invalid": isInvalid ? true : undefined,
      "aria-describedby": describedBy === "" ? undefined : describedBy,
    } as const;
  }

  function saveApplication(values: CreateApplication, attachedVersionIds: string[]) {
    if (target.application === undefined) {
      return target.create(values, attachedVersionIds);
    }
    const { jobDescription: submittedDescription, ...otherValues } = values;
    return target.update(
      target.application.id,
      isDescriptionChanged ? { ...otherValues, jobDescription: submittedDescription } : otherValues,
      hasAttachmentChanges ? attachedVersionIds : undefined,
    );
  }

  function showRejection({ invalidFields }: ApplicationRejection) {
    const shownFields = [
      ...invalidFields.filter(isApplicationFormField),
      ...invalidFields.filter(isSalaryFormField),
      ...invalidFields.filter((field) => field === "jobDescription"),
    ];
    for (const field of shownFields) {
      setError(field, { type: "server" });
    }
    if (shownFields.includes("jobDescription")) {
      setJobDescriptionView(JobDescriptionView.Edit);
    }
    if (invalidFields.includes("attachments")) {
      setFailure(t.documents.refused);
    } else if (shownFields.length < invalidFields.length) {
      setFailure(t.rejected);
    }
  }

  function handleJsonRead(reading: ApplicationJsonReading) {
    const nextValues = jsonReadingToFormValues(reading);
    for (const key of Object.keys(nextValues) as (keyof CreateApplicationInput)[]) {
      setValue(key, nextValues[key], { shouldDirty: true });
    }
    // After the values: setting them counts as changing them, which clears their marks.
    setPasteRejected(reading.rejected);
    if (reading.values.salary) {
      setIsSalaryOpen(true);
    }
    if (reading.values.contact) {
      setIsContactOpen(true);
    }
    if (reading.values.jobDescription !== undefined) {
      setIsJobDescriptionOpen(true);
      setJobDescriptionView(JobDescriptionView.Read);
    }
  }

  // Drops the marks of `fields`, accepting them empty, and returns focus to the first one's control.
  function handleLeaveEmpty(fields: readonly JsonApplicationField[]) {
    setPasteRejected((rejected) => rejected.filter(({ field }) => !fields.includes(field)));
    const [firstField] = fields;
    if (firstField !== undefined) {
      setFocus(getPastedValueControl(firstField));
    }
  }

  function handleCityPick(changeCity: (city: string) => void, city: string, country: string) {
    changeCity(city);
    setValue("country", country, { shouldDirty: true, shouldValidate: isSubmitted });
  }

  const handleFormSubmit = handleSubmit(
    (values) => {
      setFailure(null);
      // A marked field must be changed or left empty on purpose before anything is saved.
      const markedControl = findFirstPastedValueControl(pasteRejected);
      setIsPasteBlocked(markedControl !== undefined);
      if (markedControl !== undefined) {
        setFocus(markedControl);
        return;
      }
      if (saveExplanation.isReadOnly) {
        saveExplanation.show();
        return;
      }
      const submittedValues = getValues();
      const submittedAttachments = attachments;
      startSaving(async () => {
        try {
          const rejection = await saveApplication(
            values,
            submittedAttachments.map(({ versionId }) => versionId),
          );
          showRejection(rejection);
          if (isEditing && rejection.invalidFields.length === 0) {
            // What was saved becomes the baseline; edits typed meanwhile stay.
            reset(submittedValues, { keepValues: true });
            setSavedAttachments(submittedAttachments);
            toast.success(t.saved);
          }
        } catch (error) {
          // A successful save of a new application redirects, and Next.js
          // delivers that redirect here as a thrown error.
          // unstable_rethrow hands these back to Next.js; only real failures pass.
          unstable_rethrow(error);
          setFailure(t.saveFailed);
        }
      });
    },
    (invalid) => {
      setIsPasteBlocked(pasteRejected.length > 0);
      // Open before react-hook-form moves focus to the first error, which it
      // cannot do inside a closed <details>.
      flushSync(() => {
        if (invalid.salary) {
          setIsSalaryOpen(true);
        }
        if (invalid.contact) {
          setIsContactOpen(true);
        }
        if (invalid.jobDescription) {
          setIsJobDescriptionOpen(true);
          setJobDescriptionView(JobDescriptionView.Edit);
        }
      });
    },
  );

  return (
    <form onSubmit={(event) => void handleFormSubmit(event)} noValidate className="contents">
      {/* Below wide, text inputs and selects are 44px high, for touch. */}
      <div className="flex flex-col gap-4.5 max-wide:[&_input:not([type=checkbox],[type=radio],[type=file])]:h-11 max-wide:[&_select]:h-11">
        {!isEditing && jsonFormatHref !== undefined && (
          <JsonPaste onRead={handleJsonRead} formatHref={jsonFormatHref} />
        )}

        <div className="grid gap-x-3.5 gap-y-4.5 medium:grid-cols-[2fr_1fr] wide:grid-cols-[4fr_5fr_3fr]">
          <LabelledField
            field="companyName"
            className="medium:col-span-2 wide:col-span-1"
            {...getFieldState("companyName")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Input
              id="companyName"
              autoComplete="organization"
              {...getAriaProps("companyName")}
              {...register("companyName")}
            />
          </LabelledField>

          <LabelledField
            field="positionTitle"
            {...getFieldState("positionTitle")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Input
              id="positionTitle"
              autoComplete="organization-title"
              {...getAriaProps("positionTitle")}
              {...register("positionTitle")}
            />
          </LabelledField>

          <LabelledField
            field="seniority"
            {...getFieldState("seniority")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <NativeSelect
              id="seniority"
              className="w-full"
              {...getAriaProps("seniority")}
              {...register("seniority", { setValueAs: blankToNull })}
            >
              <NativeSelectOption value="">{t.seniorityUnset}</NativeSelectOption>
              {seniorities.map((seniority) => (
                <NativeSelectOption key={seniority} value={seniority}>
                  {messages.applications.seniority[seniority]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </LabelledField>
        </div>

        {!isEditing && (
          <div className="grid gap-3.5 medium:grid-cols-2 wide:grid-cols-4">
            <LabelledField
              field="status"
              {...getFieldState("status")}
              onLeaveEmpty={handleLeaveEmpty}
            >
              <NativeSelect
                id="status"
                className="w-full"
                {...getAriaProps("status")}
                {...register("status", { deps: "appliedAt" })}
              >
                {applicationStatuses.map((status) => (
                  <NativeSelectOption key={status} value={status}>
                    {messages.applications.status[status]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </LabelledField>

            <LabelledField
              field="appliedAt"
              {...getFieldState("appliedAt")}
              onLeaveEmpty={handleLeaveEmpty}
            >
              <Controller
                control={control}
                name="appliedAt"
                render={({ field: { ref, name, value, onChange, onBlur } }) => (
                  <Input
                    id="appliedAt"
                    type="date"
                    ref={ref}
                    name={name}
                    value={toDayInputValue(value)}
                    onChange={(event) => onChange(dayToInstant(event.target.value))}
                    onBlur={onBlur}
                    {...getAriaProps("appliedAt")}
                  />
                )}
              />
            </LabelledField>
          </div>
        )}

        <div className="grid gap-x-3.5 gap-y-4.5 medium:grid-cols-2 wide:grid-cols-4">
          <LabelledField
            field="city"
            {...getFieldState("city")}
            hint={t.city.hint}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Controller
              control={control}
              name="city"
              render={({ field: { ref, value, onChange, onBlur } }) => (
                <CityField
                  id="city"
                  ref={ref}
                  value={typeof value === "string" ? value : ""}
                  search={citySearch}
                  onChange={onChange}
                  onPick={(city, country) => handleCityPick(onChange, city, country)}
                  onBlur={onBlur}
                  {...getAriaProps("city", { hasHint: true })}
                />
              )}
            />
          </LabelledField>

          <LabelledField
            field="country"
            {...getFieldState("country")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Input
              id="country"
              autoComplete="country-name"
              {...getAriaProps("country")}
              {...register("country")}
            />
          </LabelledField>

          <LabelledField
            field="workMode"
            {...getFieldState("workMode")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <NativeSelect
              id="workMode"
              className="w-full"
              {...getAriaProps("workMode")}
              {...register("workMode", { setValueAs: blankToNull })}
            >
              <NativeSelectOption value="">{t.workModeUnset}</NativeSelectOption>
              {workModes.map((workMode) => (
                <NativeSelectOption key={workMode} value={workMode}>
                  {messages.applications.workMode[workMode]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </LabelledField>

          <LabelledField
            field="channel"
            {...getFieldState("channel")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <NativeSelect
              id="channel"
              className="w-full"
              {...getAriaProps("channel")}
              {...register("channel")}
            >
              {channels.map((channel) => (
                <NativeSelectOption key={channel} value={channel}>
                  {messages.applications.channel[channel]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </LabelledField>
        </div>

        <div className="grid gap-x-3.5 gap-y-4.5 medium:grid-cols-2 wide:grid-cols-3">
          <LabelledField
            field="source"
            className="medium:col-span-2 wide:col-span-1"
            {...getFieldState("source")}
            hint={t.source.hint}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Controller
              control={control}
              name="source"
              render={({ field: { ref, value, onChange, onBlur } }) => (
                <SourceField
                  id="source"
                  ref={ref}
                  value={typeof value === "string" ? value : ""}
                  search={sourceSearch}
                  onChange={onChange}
                  onBlur={onBlur}
                  {...getAriaProps("source", { hasHint: true })}
                />
              )}
            />
          </LabelledField>

          <LabelledField
            field="sourceUrl"
            {...getFieldState("sourceUrl")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Input
              id="sourceUrl"
              type="url"
              inputMode="url"
              className={MONO_CLASS}
              {...getAriaProps("sourceUrl")}
              {...register("sourceUrl")}
            />
          </LabelledField>

          <LabelledField
            field="applicationUrl"
            {...getFieldState("applicationUrl")}
            onLeaveEmpty={handleLeaveEmpty}
          >
            <Input
              id="applicationUrl"
              type="url"
              inputMode="url"
              className={MONO_CLASS}
              {...getAriaProps("applicationUrl")}
              {...register("applicationUrl")}
            />
          </LabelledField>
        </div>

        <LabelledField field="notes" {...getFieldState("notes")} onLeaveEmpty={handleLeaveEmpty}>
          <Textarea id="notes" rows={4} {...getAriaProps("notes")} {...register("notes")} />
        </LabelledField>

        <SalaryFields
          control={control}
          register={register}
          pasteRejected={salaryPasteRejected}
          onLeaveEmpty={handleLeaveEmpty}
          errors={errors.salary}
          isOpen={isSalaryShown}
          onOpenChange={setIsSalaryOpen}
        />

        <ContactFields
          control={control}
          register={register}
          pasteRejected={contactPasteRejected}
          onLeaveEmpty={handleLeaveEmpty}
          errors={errors.contact}
          isOpen={isContactShown}
          onOpenChange={setIsContactOpen}
        />

        <DocumentsPanel
          documents={documents}
          attached={attachments}
          onChange={setAttachments}
          upload={uploadDocument}
          onUploaded={setAwaitedUpload}
        />

        <JobDescriptionPanel
          register={register}
          text={typeof jobDescription === "string" ? jobDescription : ""}
          isInvalid={isJobDescriptionInvalid}
          pastedValues={jobDescriptionPasteRejected}
          onLeaveEmpty={() => handleLeaveEmpty(["jobDescription"])}
          isOpen={isJobDescriptionShown}
          onOpenChange={setIsJobDescriptionOpen}
          view={jobDescriptionView}
          onViewChange={setJobDescriptionView}
        />

        {isPasteBlocked && pasteRejected.length > 0 && (
          <FailureAlert>{t.paste.unresolved}</FailureAlert>
        )}

        {failure !== null && (
          <div ref={scrollToFailure}>
            <FailureAlert>{failure}</FailureAlert>
          </div>
        )}
      </div>

      <FormActions>
        <ReadOnlyExplanation explanation={saveExplanation} side="top" className="max-medium:flex">
          <Button
            type="submit"
            size="lg"
            disabled={isPending || isUnchanged || !isHydrated}
            className={cn(
              ACTION_BUTTON_CLASS,
              // The kit's hover, 80%, fails AA contrast on the block's surface.
              "hover:bg-primary/90",
              !isHydrated && AWAITING_HYDRATION_CLASS,
            )}
          >
            {getSubmitLabel({ isPending, isEditing })}
          </Button>
        </ReadOnlyExplanation>
        <Button
          asChild
          variant="outline"
          size="lg"
          className={cn(ACTION_BUTTON_CLASS, "border-input bg-transparent dark:bg-transparent")}
        >
          <Link href={backHref}>{messages.applications.back}</Link>
        </Button>
      </FormActions>
    </form>
  );
}
