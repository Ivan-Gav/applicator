"use server";

import { redirect } from "next/navigation";
import { decideAuthorization } from "@/adapters/supabase/auth";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { ConsentFailure, isConsentDecision } from "@/domain/user/model";

/**
 * Records the user's decision on a consent request and sends the browser
 * back to the program that asked; resolves only with why it could not.
 * `authorizationId` comes from the consent form, so it is client-supplied.
 */
export async function decideConsent(
  authorizationId: unknown,
  decision: unknown,
): Promise<ConsentFailure> {
  await requireWriter();
  if (typeof authorizationId !== "string" || !isConsentDecision(decision)) {
    return ConsentFailure.Unknown;
  }
  const outcome = await decideAuthorization(authorizationId, decision);
  if (!outcome.isOk) {
    return outcome.reason;
  }
  // Off this site by design: Supabase builds it from the redirect URI
  // registered for the program, never from this request.
  redirect(outcome.redirectUrl);
}
