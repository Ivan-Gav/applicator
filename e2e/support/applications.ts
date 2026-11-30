import type { APIRequestContext } from "@playwright/test";
import { toRow } from "@/adapters/supabase/application.mapper";
import { createServiceRoleClient } from "@/adapters/supabase/service-role.client";
import { routes } from "@/app/routes";
import type { ApplicationStatus } from "@/domain/application/model";
import { type CreateApplicationInput, createApplicationSchema } from "@/domain/application/schema";

/** The id of the user whose session `request` carries. */
export async function fetchSignedInUserId(request: APIRequestContext): Promise<string> {
  const response = await request.get(routes.apiMe, { maxRedirects: 0 });
  if (!response.ok()) {
    throw new Error(`${routes.apiMe} answered ${response.status()}; is the session stored?`);
  }
  const { id } = (await response.json()) as { id: string };
  return id;
}

/** Deletes every application of the user whose session `request` carries. */
export async function removeApplications(request: APIRequestContext): Promise<void> {
  const userId = await fetchSignedInUserId(request);
  const { error } = await createServiceRoleClient()
    .from("application")
    .delete()
    .eq("user_id", userId);
  if (error) {
    throw error;
  }
}

/** Deletes the applications with these ids, whoever owns them. */
export async function removeApplicationsById(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const { error } = await createServiceRoleClient().from("application").delete().in("id", ids);
  if (error) {
    throw error;
  }
}

/**
 * Stores an application for the user whose session `request` carries, its
 * status entered at `statusChangedAt` (the database's now() if omitted).
 * Returns its id.
 */
export async function seedApplication(
  request: APIRequestContext,
  input: CreateApplicationInput,
  statusChangedAt?: Date,
): Promise<string> {
  const userId = await fetchSignedInUserId(request);
  const { data, error } = await createServiceRoleClient()
    .from("application")
    .insert({
      ...toRow(userId, createApplicationSchema.parse(input)),
      status_changed_at: statusChangedAt?.toISOString(),
    })
    .select("id")
    .single();
  if (error) {
    throw error;
  }
  return data.id;
}

/** Stores several applications at once for the user whose session `request` carries. */
export async function seedApplications(
  request: APIRequestContext,
  inputs: readonly CreateApplicationInput[],
): Promise<void> {
  const userId = await fetchSignedInUserId(request);
  const { error } = await createServiceRoleClient()
    .from("application")
    .insert(inputs.map((input) => toRow(userId, createApplicationSchema.parse(input))));
  if (error) {
    throw error;
  }
}

/**
 * Moves an application to `status` at `at`, as a status change in the app
 * does: the database journals it, and it counts as the last contact.
 */
export async function moveApplication(
  id: string,
  status: ApplicationStatus,
  at: Date,
): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("application")
    .update({
      status,
      status_changed_at: at.toISOString(),
      last_contact_at: at.toISOString(),
    })
    .eq("id", id);
  if (error) {
    throw error;
  }
}

/** Archives an application, whoever owns it. */
export async function archiveApplicationById(id: string, at: Date): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("application")
    .update({ archived_at: at.toISOString() })
    .eq("id", id);
  if (error) {
    throw error;
  }
}
