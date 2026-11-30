import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildSignInPath, SIGN_IN_REASON_HEADER } from "@/app/routes";
import { isSignInFailureReason, type User } from "@/domain/user/model";
import { getCurrentUser } from "./current-user";
import { readRequestedPath } from "./requested-path";

/**
 * Decides on access: redirects to sign-in without a valid session, carrying
 * the requested path and, if the proxy found one, the reason.
 *
 * Throws AuthUnavailableError when Supabase cannot be reached.
 */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    const reason = (await headers()).get(SIGN_IN_REASON_HEADER);
    redirect(
      buildSignInPath({
        reason: isSignInFailureReason(reason) ? reason : undefined,
        redirectTo: await readRequestedPath(),
      }),
    );
  }
  return user;
}
