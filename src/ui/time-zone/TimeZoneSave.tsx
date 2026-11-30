"use client";

import { useEffect } from "react";
import { isTimeZone } from "@/lib/time-zone";

export type TimeZoneSaveProps = {
  /** The zone saved on the account, null when none is. */
  savedTimeZone: string | null;
  save: (timeZone: string) => Promise<void>;
};

/**
 * Saves the browser's time zone on the account when it differs from the one
 * saved there, so that what reads the data without a browser, such as an
 * assistant, uses the zone of the browser last used.
 */
export function TimeZoneSave({ savedTimeZone, save }: TimeZoneSaveProps) {
  useEffect(() => {
    const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isTimeZone(browserTimeZone) && browserTimeZone !== savedTimeZone) {
      void save(browserTimeZone);
    }
  }, [savedTimeZone, save]);

  return null;
}
