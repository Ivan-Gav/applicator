"use server";

import { saveUserTimeZone } from "@/adapters/supabase/auth";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { isTimeZone } from "@/lib/time-zone";

/**
 * Saves the zone the browser reports on the user's account. Nothing waits
 * for it: when Supabase does not store it, the next page tries again.
 */
export async function saveTimeZone(timeZone: unknown): Promise<void> {
  const user = await requireWriter();
  if (!isTimeZone(timeZone) || timeZone === user.timeZone) {
    return;
  }
  if (!(await saveUserTimeZone(timeZone))) {
    console.error("Supabase did not save the user's time zone.");
  }
}
