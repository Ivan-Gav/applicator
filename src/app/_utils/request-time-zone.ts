import { cookies } from "next/headers";
import { resolveTimeZone, TIME_ZONE_COOKIE } from "@/lib/time-zone";

/** The viewer's time zone as their browser reported it; UTC until it has. */
export async function readRequestTimeZone(): Promise<string> {
  return resolveTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
}
