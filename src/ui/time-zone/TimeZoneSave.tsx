"use client";

import { useEffect } from "react";
import { isTimeZone } from "@/lib/time-zone";

export type TimeZoneSaveProps = {
  /** The zone saved on the account, null when none is. */
  saved: string | null;
  save: (timeZone: string) => Promise<void>;
};

/**
 * Saves the browser's time zone on the account when it differs from the one
 * saved there, so that what reads the data without a browser, such as an
 * assistant, uses the zone of the browser last used.
 */
export function TimeZoneSave({ saved, save }: TimeZoneSaveProps) {
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isTimeZone(zone) && zone !== saved) {
      void save(zone);
    }
  }, [saved, save]);

  return null;
}
