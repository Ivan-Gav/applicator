import { redirect } from "next/navigation";
import { buildAfterSignInPath, readRedirectTo } from "@/app/routes";
import { getCurrentUserIfReachable } from "./current-user";
import { readRequestedPath } from "./requested-path";

/**
 * Sends a signed-in user where sign-in would have taken them, honouring
 * `redirectTo`. Anyone else passes, including when Supabase is unreachable.
 */
export async function requireAnonymous(): Promise<void> {
  if (await getCurrentUserIfReachable()) {
    const path = await readRequestedPath();
    redirect(buildAfterSignInPath(path && readRedirectTo(path)));
  }
}
