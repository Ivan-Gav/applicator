"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendMagicLink, signInWithPassword, signOutCurrentSession } from "@/adapters/supabase/auth";
import { buildMagicLinkCallbackPath, routes } from "@/app/routes";
import {
  DemoEntryFailure,
  MagicLinkRequestStatus,
  type MagicLinkRequestOutcome,
  PasswordSignInStatus,
} from "@/domain/user/model";
import { signInSchema } from "@/domain/user/schema";
import { toSameSitePath } from "@/lib/same-site-path";
import { readDemoAccount } from "./_utils/demo-account";
import { requireUser } from "./_utils/require-user";

async function readRequestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  if (origin) {
    return origin;
  }
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host) {
    throw new Error("Cannot determine the request origin for the magic link callback");
  }
  return `${requestHeaders.get("x-forwarded-proto") ?? "http"}://${host}`;
}

// Not behind requireUser(): it creates the session. `redirectTo` comes from
// the sign-in form, so it is client-supplied.
export async function requestMagicLink(
  redirectTo: unknown,
  input: unknown,
): Promise<MagicLinkRequestOutcome> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return { status: MagicLinkRequestStatus.InvalidEmail };
  }
  // The callback must hit the origin that holds the PKCE verifier cookie.
  const callbackUrl = new URL(
    buildMagicLinkCallbackPath(toSameSitePath(redirectTo)),
    await readRequestOrigin(),
  ).toString();
  return sendMagicLink(parsed.data.email, callbackUrl);
}

// Not behind requireUser(): it creates the session. Signs in as the demo
// account and redirects to the applications; resolves only with why it could not.
export async function enterDemo(): Promise<DemoEntryFailure> {
  const account = readDemoAccount();
  if (!account) {
    console.error(
      "The demo account is not configured: set DEMO_ACCOUNT_EMAIL and DEMO_ACCOUNT_PASSWORD.",
    );
    return DemoEntryFailure.NotConfigured;
  }
  switch (await signInWithPassword(account.email, account.password)) {
    case PasswordSignInStatus.Refused:
      console.error("Supabase refused the demo account credentials.");
      return DemoEntryFailure.Refused;
    case PasswordSignInStatus.Unavailable:
      return DemoEntryFailure.Unavailable;
    case PasswordSignInStatus.SignedIn:
      revalidatePath(routes.home, "layout");
      redirect(routes.applications);
  }
}

// Never a GET: any third-party page could trigger it with an image tag.
export async function signOut(): Promise<void> {
  await requireUser();
  await signOutCurrentSession();
  revalidatePath(routes.home, "layout");
  redirect(routes.signIn);
}

// Signs out this session only: other visitors share the demo account.
export async function leaveDemo(): Promise<void> {
  await requireUser();
  await signOutCurrentSession();
  revalidatePath(routes.home, "layout");
  redirect(routes.home);
}
