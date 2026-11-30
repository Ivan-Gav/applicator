import type { User as SupabaseUser } from "@supabase/supabase-js";
import type { User } from "@/domain/user/model";
import { isTimeZone } from "@/lib/time-zone";
import { appMetadataKey, userMetadataKey } from "./auth.constants";

export function toUser(row: SupabaseUser): User {
  if (!row.email) {
    // Email is the only way to sign in here, so a user without one cannot exist.
    throw new Error(`Supabase user ${row.id} has no email address`);
  }
  const timeZone: unknown = row.user_metadata[userMetadataKey.timeZone];
  return {
    id: row.id,
    email: row.email,
    createdAt: new Date(row.created_at),
    isReadOnly: row.app_metadata[appMetadataKey.readOnly] === true,
    // Written by the user's own session, so anything may be there.
    timeZone: isTimeZone(timeZone) ? timeZone : null,
  };
}
