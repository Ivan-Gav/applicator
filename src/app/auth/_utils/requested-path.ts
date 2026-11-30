import { headers } from "next/headers";
import { REQUESTED_PATH_HEADER } from "@/app/routes";
import { toSameSitePath } from "@/lib/same-site-path";

/** The path and query of the current request, as the proxy recorded it. */
export async function readRequestedPath(): Promise<string | null> {
  return toSameSitePath((await headers()).get(REQUESTED_PATH_HEADER));
}
