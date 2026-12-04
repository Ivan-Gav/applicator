import { type NextRequest, NextResponse } from "next/server";
import { authenticate, completeSignInFromCallback } from "@/adapters/supabase/auth";
import { buildAfterSignInPath, REDIRECT_TO_PARAM, buildSignInPath } from "@/app/routes";
import { AuthenticationStatus } from "@/domain/user/model";
import { toSameSitePath } from "@/lib/same-site-path";

function redirectToPath(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

/**
 * Where the magic link lands; every failure ends on the sign-in page with a
 * reason. Not behind requireUser(): it creates the session.
 */
export async function GET(request: NextRequest) {
  const requested = toSameSitePath(request.nextUrl.searchParams.get(REDIRECT_TO_PARAM));
  const destination = buildAfterSignInPath(requested);

  // A reload replays an already exchanged code; the session from the first
  // exchange is still in the cookies. When Supabase is unreachable, the
  // exchange below reports it.
  if ((await authenticate()).status === AuthenticationStatus.SignedIn) {
    return redirectToPath(request, destination);
  }

  const result = await completeSignInFromCallback(request.nextUrl.searchParams);
  return redirectToPath(
    request,
    result.isOk ? destination : buildSignInPath({ reason: result.reason, redirectTo: requested }),
  );
}
