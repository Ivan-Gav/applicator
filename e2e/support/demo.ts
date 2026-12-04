import { appMetadataKey, supabaseErrorCode } from "@/adapters/supabase/auth.constants";
import { createServiceRoleClient } from "@/adapters/supabase/service-role.client";
import { readDemoAccount } from "@/app/auth/_utils/demo-account";

// Large enough for every account the local stack holds.
const USERS_PER_PAGE = 1000;

/**
 * Makes the account the app enters as the demo exist, read-only, with the
 * configured password. Leaves whatever data it holds.
 */
export async function ensureDemoAccount(): Promise<void> {
  const account = readDemoAccount();
  if (!account) {
    throw new Error(
      "Set DEMO_ACCOUNT_EMAIL and DEMO_ACCOUNT_PASSWORD for the app and the tests (see .env.example).",
    );
  }
  const { auth } = createServiceRoleClient();
  const attributes = {
    password: account.password,
    app_metadata: { [appMetadataKey.readOnly]: true },
  };
  const created = await auth.admin.createUser({
    email: account.email,
    email_confirm: true,
    ...attributes,
  });
  if (!created.error) {
    return;
  }
  if (created.error.code !== supabaseErrorCode.emailExists) {
    throw created.error;
  }
  const { data, error } = await auth.admin.listUsers({ perPage: USERS_PER_PAGE });
  if (error) {
    throw error;
  }
  const existing = data.users.find((user) => user.email === account.email);
  if (!existing) {
    throw new Error(`Supabase reports ${account.email} exists but does not list it`);
  }
  const updated = await auth.admin.updateUserById(existing.id, attributes);
  if (updated.error) {
    throw updated.error;
  }
}
