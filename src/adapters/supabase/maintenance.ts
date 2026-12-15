/**
 * SERVICE ROLE: BYPASSES ROW LEVEL SECURITY AND THE STORAGE POLICIES.
 * For scripts/maintenance.mts only (enforced by ESLint); never part of a request.
 */
import type { ApplicationRepository } from "@/domain/application/repository";
import { buildStatusTransition, isAppliedDateRequired } from "@/domain/application/rules";
import { createApplicationSchema } from "@/domain/application/schema";
import type { Dataset, DatasetAttachment } from "@/domain/dataset/model";
import { assertValidDataset } from "@/domain/dataset/rules";
import { formatDetails } from "@/domain/document/format";
import type { DocumentStorage, StorageKey } from "@/domain/document/storage";
import type { User } from "@/domain/user/model";
import {
  toDomain as applicationToDomain,
  toRow,
  toStatusTransitionRow,
} from "./application.mapper";
import { SupabaseApplicationRepository } from "./application.repository";
import { appMetadataKey } from "./auth.constants";
import { toVersionRow } from "./document.mapper";
import { SupabaseDocumentStorage } from "./document.storage";
import { getSupabaseUrl } from "./env";
import { type MaintenanceTarget, readMaintenanceTarget } from "./maintenance-target";
import { createServiceRoleClient } from "./service-role.client";
import { toUser } from "./user.mapper";
import { toStorageError } from "./to-storage-error";

// The most rows or users one call returns.
const PAGE_SIZE = 1000;

/** The Supabase project the maintenance functions act on. */
export function getMaintenanceTarget(): MaintenanceTarget {
  return readMaintenanceTarget(getSupabaseUrl());
}

/** Document storage that reaches every user's files. */
export function createStorageOfAllUsers(): DocumentStorage {
  return new SupabaseDocumentStorage(createServiceRoleClient());
}

/** The user with this email address, or null when there is none. */
export async function findUser(email: string): Promise<User | null> {
  const { auth } = createServiceRoleClient();
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page += 1) {
    const { data, error } = await auth.admin.listUsers({ page, perPage: PAGE_SIZE });
    if (error) {
      throw error;
    }
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === wanted);
    if (user) {
      return toUser(user);
    }
    if (data.users.length < PAGE_SIZE) {
      return null;
    }
  }
}

/** Deletes the user; the database deletes their rows with them, but not their files. */
export async function deleteUser(userId: string): Promise<void> {
  const { error } = await createServiceRoleClient().auth.admin.deleteUser(userId);
  if (error) {
    throw error;
  }
}

/** The storage key of every document version, whoever owns it. */
export async function fetchReferencedStorageKeys(): Promise<Set<StorageKey>> {
  const client = createServiceRoleClient();
  const keys = new Set<StorageKey>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from("document_version")
      .select("storage_key")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      throw error;
    }
    for (const row of data) {
      keys.add(row.storage_key);
    }
    if (data.length < PAGE_SIZE) {
      return keys;
    }
  }
}

/**
 * Makes the account with this address read-only and sets its password,
 * creating it, already confirmed, when there is none. Returns its id.
 */
export async function setUpReadOnlyAccount(email: string, password: string): Promise<string> {
  const { auth } = createServiceRoleClient();
  const appMetadata = { [appMetadataKey.readOnly]: true };
  const existing = await findUser(email);
  const { data, error } = existing
    ? await auth.admin.updateUserById(existing.id, { password, app_metadata: appMetadata })
    : await auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: appMetadata,
      });
  if (error) {
    throw toStorageError("read-only account set-up", error);
  }
  return data.user.id;
}

/**
 * The account with this address, created, already confirmed and without a
 * password, when there is none: it signs in by magic link.
 */
export async function findOrCreateUser(email: string): Promise<User> {
  const existing = await findUser(email);
  if (existing) {
    return existing;
  }
  const { data, error } = await createServiceRoleClient().auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (error) {
    throw toStorageError("account creation", error);
  }
  return toUser(data.user);
}

/** Reads every user's applications. */
export function createApplicationRepositoryOfAllUsers(): ApplicationRepository {
  return new SupabaseApplicationRepository(createServiceRoleClient());
}

/** Deletes every application of the user, with its history and attachments. Documents stay. */
export async function deleteApplications(userId: string): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("application")
    .delete()
    .eq("user_id", userId);
  if (error) {
    throw toStorageError("application deletion", error);
  }
}

/** Deletes every application and document of the user, then their files. The user stays. */
export async function clearAccount(userId: string): Promise<void> {
  const client = createServiceRoleClient();
  const storage = new SupabaseDocumentStorage(client);
  const files = await storage.listOwnedBy(userId);
  // Applications first: an attached version restricts the deletion of its document.
  for (const table of ["application", "document"] as const) {
    const { error } = await client.from(table).delete().eq("user_id", userId);
    if (error) {
      throw toStorageError(`${table} deletion`, error);
    }
  }
  await storage.remove(files.map((file) => file.key));
}

/**
 * Writes the dataset into the user's account, beside what it holds, with
 * the dates it carries. Each file is stored before the row naming it; each
 * status step is a transition the database journals as the app's are.
 * Not one transaction: a failure leaves what was written so far.
 */
export async function importDataset(userId: string, dataset: Dataset): Promise<void> {
  assertValidDataset(dataset);
  const client = createServiceRoleClient();
  const storage = new SupabaseDocumentStorage(client);

  // By document key: the document's id and its version ids, oldest first.
  const stored = new Map<string, { documentId: string; versionIds: string[] }>();
  function toAttachedRow(applicationId: string, attachment: DatasetAttachment, position: number) {
    const document = stored.get(attachment.document);
    const versionId = document?.versionIds[attachment.version];
    if (!document || versionId === undefined) {
      throw new Error(`No stored version ${attachment.version} of "${attachment.document}"`);
    }
    return {
      user_id: userId,
      application_id: applicationId,
      document_id: document.documentId,
      document_version_id: versionId,
      position,
    };
  }

  for (const { key, details, versions } of dataset.documents) {
    const { data: document, error } = await client
      .from("document")
      .insert({
        user_id: userId,
        type: details.type,
        title: details.title,
        language: details.language,
        created_at: versions[0]?.uploadedAt.toISOString(),
      })
      .select("id")
      .single();
    if (error) {
      throw toStorageError("document insert", error);
    }
    const ids: string[] = [];
    for (const version of versions) {
      const storageKey = await storage.save(
        userId,
        version.content,
        formatDetails[version.format].mediaType,
      );
      const { data: row, error: versionError } = await client
        .from("document_version")
        .insert({
          ...toVersionRow(userId, document.id, {
            storageKey,
            fileName: version.fileName,
            format: version.format,
            sizeBytes: version.content.size,
            label: version.label,
          }),
          uploaded_at: version.uploadedAt.toISOString(),
        })
        .select("id")
        .single();
      if (versionError) {
        throw toStorageError("document version insert", versionError);
      }
      ids.push(row.id);
    }
    stored.set(key, { documentId: document.id, versionIds: ids });
  }

  for (const { fields, history, archivedAt, attachments } of dataset.applications) {
    const [recorded, ...later] = history;
    if (!recorded) {
      continue;
    }
    const application = createApplicationSchema.parse({
      ...fields,
      status: recorded.status,
      appliedAt: isAppliedDateRequired(recorded.status) ? recorded.at : null,
    });
    const { data: row, error } = await client
      .from("application")
      .insert({
        ...toRow(userId, application),
        created_at: recorded.at.toISOString(),
        status_changed_at: recorded.at.toISOString(),
      })
      .select()
      .single();
    if (error) {
      throw toStorageError("application insert", error);
    }

    let current = applicationToDomain(row);
    for (const step of later) {
      current = buildStatusTransition(current, step.status, step.at);
      const { error: stepError } = await client
        .from("application")
        .update(toStatusTransitionRow(current))
        .eq("id", current.id);
      if (stepError) {
        throw toStorageError("application transition", stepError);
      }
    }

    if (archivedAt !== null) {
      const { error: archiveError } = await client
        .from("application")
        .update({ archived_at: archivedAt.toISOString() })
        .eq("id", current.id);
      if (archiveError) {
        throw toStorageError("application archive", archiveError);
      }
    }

    if (attachments.length > 0) {
      const { error: attachError } = await client
        .from("application_document")
        .insert(
          attachments.map((attachment, index) => toAttachedRow(current.id, attachment, index + 1)),
        );
      if (attachError) {
        throw toStorageError("attachment insert", attachError);
      }
    }
  }
}
