import type { NextRequest } from "next/server";
import { resolveSession } from "@/adapters/supabase/proxy-session";
import { REQUESTED_PATH_HEADER, SIGN_IN_REASON_HEADER } from "@/app/routes";
import { SessionState, SignInFailureReason } from "@/domain/user/model";

/**
 * Refreshes the access token, which server components cannot write back as
 * cookies, and tags the request with the requested path and why a session
 * ended. Not an authorisation check; never redirects.
 */
export async function proxy(request: NextRequest) {
  const session = await resolveSession(request);

  request.headers.set(
    REQUESTED_PATH_HEADER,
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  request.headers.delete(SIGN_IN_REASON_HEADER);
  if (session.state === SessionState.Expired) {
    // The dead session is already gone from the request; this tells requireUser() why.
    request.headers.set(SIGN_IN_REASON_HEADER, SignInFailureReason.SessionExpired);
  }

  return session.forward();
}

export const config = {
  matcher: [
    // Must be a literal: Next.js reads the matcher statically at build time.
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
