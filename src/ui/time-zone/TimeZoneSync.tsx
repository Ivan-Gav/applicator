"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isTimeZone, TIME_ZONE_COOKIE } from "@/lib/time-zone";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

function readCookie(name: string): string | null {
  const entry = document.cookie.split("; ").find((pair) => pair.startsWith(`${name}=`));
  return entry === undefined ? null : decodeURIComponent(entry.slice(name.length + 1));
}

/**
 * Reports the browser's time zone to the server in a cookie. When it changes,
 * the page is rendered again so that its dates use the new zone.
 */
export function TimeZoneSync() {
  const router = useRouter();

  useEffect(() => {
    const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!isTimeZone(browserTimeZone) || readCookie(TIME_ZONE_COOKIE) === browserTimeZone) {
      return;
    }
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(browserTimeZone)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
    router.refresh();
  }, [router]);

  return null;
}
