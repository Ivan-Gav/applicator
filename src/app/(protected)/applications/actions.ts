"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { ZodError } from "zod";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { routes } from "@/app/routes";
import { settleEach } from "@/lib/settle-each";
import type { ApplicationRepository } from "@/domain/application/repository";
import {
  type Application,
  type ApplicationStatus,
  type BulkOutcome,
  StatusChangeFailure,
} from "@/domain/application/model";
import { buildStatusTransition, isStatusChange } from "@/domain/application/rules";
import {
  type ApplicationField,
  type ApplicationRejection,
  applicationIdSchema,
  applicationIdsSchema,
  bulkStatusChangeSchema,
  attachedVersionIdsSchema,
  createApplicationSchema,
  findInvalidApplicationFields,
  statusChangeSchema,
  updateApplicationSchema,
} from "@/domain/application/schema";

// The list and every application page below it, and the documents list,
// which names the applications its documents are attached to.
function revalidateApplications() {
  revalidatePath(routes.applications, "layout");
  revalidatePath(routes.documents);
}

const attachmentsRefused: ApplicationRejection = { invalidFields: ["attachments"] };

// What a submission was rejected on: the fields that failed to parse, then the attachments.
function toRejection(
  fieldsError: ZodError | undefined,
  hasValidAttachments: boolean,
): ApplicationField[] {
  return [
    ...(fieldsError ? findInvalidApplicationFields(fieldsError) : []),
    ...(hasValidAttachments ? [] : (["attachments"] as const)),
  ];
}

/**
 * Stores a new application for the signed-in user with `attachedVersionIds`
 * attached, then redirects to the list: on success it never returns. It
 * returns only when the input is rejected; refused attachments store nothing.
 */
export async function createApplication(
  input: unknown,
  attachedVersionIds: unknown = [],
): Promise<ApplicationRejection> {
  const user = await requireWriter();
  const parsed = createApplicationSchema.safeParse(input);
  const attached = attachedVersionIdsSchema.safeParse(attachedVersionIds);
  if (!parsed.success || !attached.success) {
    return { invalidFields: toRejection(parsed.error, attached.success) };
  }
  const repository = await createApplicationRepositoryForRequest();
  const created = await repository.create(user.id, parsed.data);
  // Without its attachments the application is not what was submitted.
  let isStored = false;
  try {
    isStored = await repository.replaceAttachedVersions(user.id, created.id, attached.data);
  } finally {
    if (!isStored) {
      await repository.delete(user.id, created.id);
    }
  }
  if (!isStored) {
    return attachmentsRefused;
  }
  revalidatePath(routes.applications);
  revalidatePath(routes.documents);
  redirect(routes.applications);
}

/**
 * Replaces the fields `input` carries, then, when given, the attached
 * versions. Resolves with no invalid fields once saved; refused attachments
 * leave the fields saved. Responds with not-found when there is no such
 * application.
 */
export async function updateApplication(
  id: unknown,
  input: unknown,
  attachedVersionIds?: unknown,
): Promise<ApplicationRejection> {
  const user = await requireWriter();
  const applicationId = applicationIdSchema.safeParse(id);
  if (!applicationId.success) {
    notFound();
  }
  const parsed = updateApplicationSchema.safeParse(input);
  const attached =
    attachedVersionIds === undefined
      ? null
      : attachedVersionIdsSchema.safeParse(attachedVersionIds);
  if (!parsed.success || (attached !== null && !attached.success)) {
    return { invalidFields: toRejection(parsed.error, attached?.success ?? true) };
  }
  const repository = await createApplicationRepositoryForRequest();
  const updated = await repository.update(user.id, applicationId.data, parsed.data);
  if (!updated) {
    notFound();
  }
  const isStored =
    attached === null ||
    (await repository.replaceAttachedVersions(user.id, applicationId.data, attached.data));
  revalidateApplications();
  return isStored ? { invalidFields: [] } : attachmentsRefused;
}

/**
 * Moves an application to any status, dated now. Stored only while the status
 * is still the one just read; resolves with `null` once stored.
 */
export async function changeApplicationStatus(
  id: unknown,
  input: unknown,
): Promise<StatusChangeFailure | null> {
  const user = await requireWriter();
  const applicationId = applicationIdSchema.safeParse(id);
  const change = statusChangeSchema.safeParse(input);
  if (!applicationId.success || !change.success) {
    return StatusChangeFailure.Invalid;
  }
  const repository = await createApplicationRepositoryForRequest();
  const current = await repository.find(user.id, applicationId.data);
  if (!current || !(await recordMove(repository, user.id, current, change.data.status))) {
    return StatusChangeFailure.Outdated;
  }
  revalidateApplications();
  return null;
}

// Moves `current` to `status`, dated now, while its stored status is still the one read.
function recordMove(
  repository: ApplicationRepository,
  userId: string,
  current: Application,
  status: ApplicationStatus,
): Promise<boolean> {
  const moved = buildStatusTransition(current, status, new Date());
  return repository.recordStatusTransition(userId, current.status, moved);
}

export async function archiveApplication(id: unknown): Promise<void> {
  const user = await requireWriter();
  const applicationId = applicationIdSchema.safeParse(id);
  if (!applicationId.success) {
    return;
  }
  const repository = await createApplicationRepositoryForRequest();
  await repository.archive(user.id, applicationId.data, new Date());
  revalidateApplications();
}

export async function unarchiveApplication(id: unknown): Promise<void> {
  const user = await requireWriter();
  const applicationId = applicationIdSchema.safeParse(id);
  if (!applicationId.success) {
    return;
  }
  const repository = await createApplicationRepositoryForRequest();
  await repository.unarchive(user.id, applicationId.data);
  revalidateApplications();
}

export async function deleteApplication(id: unknown): Promise<void> {
  const user = await requireWriter();
  const applicationId = applicationIdSchema.safeParse(id);
  if (!applicationId.success) {
    return;
  }
  const repository = await createApplicationRepositoryForRequest();
  await repository.delete(user.id, applicationId.data);
  revalidateApplications();
}

// Requests to storage in flight at once for one action on several applications.
const BULK_CONCURRENCY = 8;

/**
 * Runs `apply` for each of the user's applications `ids` names, each on its
 * own: one that fails leaves the others done. Ids that do not parse do nothing.
 */
async function applyToEach(
  userId: string,
  ids: unknown,
  apply: (repository: ApplicationRepository, id: string) => Promise<boolean>,
): Promise<BulkOutcome> {
  const applicationIds = applicationIdsSchema.safeParse(ids);
  if (!applicationIds.success) {
    return { succeededIds: [] };
  }
  const repository = await createApplicationRepositoryForRequest();
  const { succeeded } = await settleEach(
    applicationIds.data,
    (id) => apply(repository, id),
    BULK_CONCURRENCY,
  );
  if (succeeded.length > 0) {
    revalidateApplications();
  }
  return { succeededIds: succeeded };
}

/**
 * Moves each application to the status, each change recorded as a single one
 * is. One already in that status is left as it is, and counted done, unless
 * another round is asked for and the status repeats.
 */
export async function changeApplicationsStatus(ids: unknown, input: unknown): Promise<BulkOutcome> {
  const user = await requireWriter();
  const change = bulkStatusChangeSchema.safeParse(input);
  if (!change.success) {
    return { succeededIds: [] };
  }
  const { status, isAnotherRound } = change.data;
  return applyToEach(user.id, ids, async (repository, id) => {
    const current = await repository.find(user.id, id);
    if (!current) {
      return false;
    }
    return (
      !isStatusChange(current.status, status, { isAnotherRound }) ||
      recordMove(repository, user.id, current, status)
    );
  });
}

export async function archiveApplications(ids: unknown): Promise<BulkOutcome> {
  const user = await requireWriter();
  const at = new Date();
  return applyToEach(user.id, ids, async (repository, id) => {
    await repository.archive(user.id, id, at);
    return true;
  });
}

export async function unarchiveApplications(ids: unknown): Promise<BulkOutcome> {
  const user = await requireWriter();
  return applyToEach(user.id, ids, async (repository, id) => {
    await repository.unarchive(user.id, id);
    return true;
  });
}

export async function deleteApplications(ids: unknown): Promise<BulkOutcome> {
  const user = await requireWriter();
  return applyToEach(user.id, ids, async (repository, id) => {
    await repository.delete(user.id, id);
    return true;
  });
}
