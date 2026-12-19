import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Application,
  ApplicationStatus,
  ApplicationWithHistory,
  AttachedVersion,
  DocumentUse,
  StatusEvent,
} from "@/domain/application/model";
import type { ApplicationRepository, DistinctValueField } from "@/domain/application/repository";
import type { CreateApplication, UpdateApplication } from "@/domain/application/schema";
import { sortMostCommonFirst } from "@/lib/most-common-first";
import {
  applicationWithHistoryToDomain,
  attachedVersionToDomain,
  distinctValueColumns,
  documentUsesToDomain,
  statusEventToDomain,
  toDomain,
  toRow,
  toStatusTransitionRow,
  toUpdateRow,
} from "./application.mapper";
import { createSupabaseServerClient } from "./client";
import type { Database } from "./database.types";
import { toStorageError } from "./to-storage-error";

// SQLSTATEs replace_application_documents and attach_document_version raise
// for what they refuse.
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";

/**
 * Queries run with the client's token, so RLS scopes them too; the explicit
 * user filter keeps results identical to implementations without RLS.
 */
export class SupabaseApplicationRepository implements ApplicationRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  listActive(userId: string): Promise<Application[]> {
    return this.list(userId, false);
  }

  listArchived(userId: string): Promise<Application[]> {
    return this.list(userId, true);
  }

  private async list(userId: string, isArchived: boolean): Promise<Application[]> {
    const query = this.client.from("application").select().eq("user_id", userId);
    const { data, error } = await (isArchived
      ? query.not("archived_at", "is", null)
      : query.is("archived_at", null)
    )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (error) {
      throw toStorageError("application list", error);
    }
    return data.map(toDomain);
  }

  async listWithStatusHistory(userId: string): Promise<ApplicationWithHistory[]> {
    const { data, error } = await this.client
      .from("application")
      .select("*, status_event(status, occurred_at)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .order("occurred_at", { referencedTable: "status_event", ascending: true })
      .order("created_at", { referencedTable: "status_event", ascending: true });
    if (error) {
      throw toStorageError("application list with history", error);
    }
    return data.map(applicationWithHistoryToDomain);
  }

  async find(userId: string, id: string): Promise<Application | null> {
    const { data, error } = await this.client
      .from("application")
      .select()
      .eq("user_id", userId)
      .eq("id", id)
      .maybeSingle();
    if (error) {
      throw toStorageError("application find", error);
    }
    return data && toDomain(data);
  }

  async create(userId: string, application: CreateApplication): Promise<Application> {
    const { data, error } = await this.client
      .from("application")
      .insert(toRow(userId, application))
      .select()
      .single();
    if (error) {
      throw toStorageError("application insert", error);
    }
    return toDomain(data);
  }

  async update(userId: string, id: string, patch: UpdateApplication): Promise<Application | null> {
    const { data, error } = await this.client
      .from("application")
      .update(toUpdateRow(patch))
      .eq("user_id", userId)
      .eq("id", id)
      .select()
      .maybeSingle();
    if (error) {
      throw toStorageError("application update", error);
    }
    return data && toDomain(data);
  }

  async recordStatusTransition(
    userId: string,
    from: ApplicationStatus,
    moved: Application,
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from("application")
      .update(toStatusTransitionRow(moved))
      .eq("user_id", userId)
      .eq("id", moved.id)
      .eq("status", from)
      .select("id");
    if (error) {
      throw toStorageError("application transition", error);
    }
    return data.length > 0;
  }

  async archive(userId: string, id: string, at: Date): Promise<void> {
    const { error } = await this.client
      .from("application")
      .update({ archived_at: at.toISOString() })
      .eq("user_id", userId)
      .eq("id", id)
      .is("archived_at", null);
    if (error) {
      throw toStorageError("application archive", error);
    }
  }

  async unarchive(userId: string, id: string): Promise<void> {
    const { error } = await this.client
      .from("application")
      .update({ archived_at: null })
      .eq("user_id", userId)
      .eq("id", id);
    if (error) {
      throw toStorageError("application unarchive", error);
    }
  }

  async delete(userId: string, id: string): Promise<void> {
    const { error } = await this.client
      .from("application")
      .delete()
      .eq("user_id", userId)
      .eq("id", id);
    if (error) {
      throw toStorageError("application delete", error);
    }
  }

  async listStatusHistory(userId: string, applicationId: string): Promise<StatusEvent[]> {
    const { data, error } = await this.client
      .from("status_event")
      .select()
      .eq("user_id", userId)
      .eq("application_id", applicationId)
      .order("occurred_at", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      throw toStorageError("status history", error);
    }
    return data.map(statusEventToDomain);
  }

  async listAttachedVersions(userId: string, applicationId: string): Promise<AttachedVersion[]> {
    const { data, error } = await this.client
      .from("application_document")
      .select("document_id, document_version_id")
      .eq("user_id", userId)
      .eq("application_id", applicationId)
      .order("position", { ascending: true });
    if (error) {
      throw toStorageError("attached versions", error);
    }
    return data.map(attachedVersionToDomain);
  }

  async replaceAttachedVersions(
    userId: string,
    applicationId: string,
    versionIds: readonly string[],
  ): Promise<boolean> {
    const { error } = await this.client.rpc("replace_application_documents", {
      p_user_id: userId,
      p_application_id: applicationId,
      p_version_ids: [...versionIds],
    });
    if (error?.code === FOREIGN_KEY_VIOLATION || error?.code === UNIQUE_VIOLATION) {
      return false;
    }
    if (error) {
      throw toStorageError("attached versions replace", error);
    }
    return true;
  }

  async attachVersion(userId: string, applicationId: string, versionId: string): Promise<boolean> {
    const { error } = await this.client.rpc("attach_document_version", {
      p_user_id: userId,
      p_application_id: applicationId,
      p_version_id: versionId,
    });
    if (error?.code === FOREIGN_KEY_VIOLATION || error?.code === UNIQUE_VIOLATION) {
      return false;
    }
    if (error) {
      throw toStorageError("version attach", error);
    }
    return true;
  }

  async listDocumentUses(userId: string): Promise<DocumentUse[]> {
    const { data, error } = await this.client
      .from("application")
      .select("*, attachments:application_document!inner(document_id, document_version_id)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (error) {
      throw toStorageError("document uses", error);
    }
    return data.flatMap(documentUsesToDomain);
  }

  async listDistinctValues(userId: string, field: DistinctValueField): Promise<string[]> {
    const { data, error } = await this.client
      .from("application")
      .select("source")
      .eq("user_id", userId);
    if (error) {
      throw toStorageError("distinct values", error);
    }
    return sortMostCommonFirst(data.map((row) => row[distinctValueColumns[field]]));
  }
}

/** A repository acting as the user of the current request. */
export async function createApplicationRepositoryForRequest(): Promise<ApplicationRepository> {
  return new SupabaseApplicationRepository(await createSupabaseServerClient());
}
