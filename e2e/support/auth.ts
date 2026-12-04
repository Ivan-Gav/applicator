import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { callbackParam, supabaseErrorCode } from "@/adapters/supabase/auth.constants";
import { createServiceRoleClient } from "@/adapters/supabase/service-role.client";
import { AFTER_SIGN_IN_ROUTE } from "@/app/routes";
import { buildAuthCallbackPath, isAt } from "./urls";

export const AUTH_STATE_FILE = path.resolve("e2e/.auth/user.json");
export const APPLICATIONS_STATE_FILE = path.resolve("e2e/.auth/applications-user.json");
export const DOCUMENTS_STATE_FILE = path.resolve("e2e/.auth/documents-user.json");
export const DASHBOARD_STATE_FILE = path.resolve("e2e/.auth/dashboard-user.json");

// One address per scenario that mints its own link: generating a link replaces
// the previous token for that address, so two workers sharing an address would
// invalidate each other's links.
export const sharedUser = { email: "e2e@applicator.test" };
// Owns the applications journey, which needs to start from an empty list.
export const applicationsUser = { email: "e2e-applications@applicator.test" };
// Owns the documents journey, which needs to start from an empty list.
export const documentsUser = { email: "e2e-documents@applicator.test" };
// Owns the dashboard, whose numbers need applications of its own only.
export const dashboardUser = { email: "e2e-dashboard@applicator.test" };
export const formUser = { email: "e2e-form@applicator.test" };
export const signOutUser = { email: "e2e-sign-out@applicator.test" };
export const expiredSessionUser = { email: "e2e-expired-session@applicator.test" };

export async function ensureUser(email: string): Promise<void> {
  const admin = createServiceRoleClient();
  const { error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error && error.code !== supabaseErrorCode.emailExists) {
    throw error;
  }
}

/**
 * A callback URL that signs `email` in without a mailbox. Uses the token hash:
 * the admin API's action_link carries no PKCE code.
 */
export async function fetchMagicLinkCallbackUrl(email: string): Promise<string> {
  const admin = createServiceRoleClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) {
    throw error;
  }
  return buildAuthCallbackPath({ [callbackParam.tokenHash]: data.properties.hashed_token });
}

export async function signInWithMagicLink(page: Page, email: string): Promise<void> {
  await ensureUser(email);
  await page.goto(await fetchMagicLinkCallbackUrl(email));
  await expect(page).toHaveURL(isAt(AFTER_SIGN_IN_ROUTE));
}
