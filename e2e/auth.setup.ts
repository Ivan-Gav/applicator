import { expect, test as setup } from "@playwright/test";
import { messages } from "@/ui/messages";
import {
  APPLICATIONS_STATE_FILE,
  applicationsUser,
  AUTH_STATE_FILE,
  DASHBOARD_STATE_FILE,
  dashboardUser,
  DOCUMENTS_STATE_FILE,
  documentsUser,
  sharedUser,
  signInWithMagicLink,
} from "./support/auth";
import { ensureDemoAccount } from "./support/demo";

setup("set up the demo account", async () => {
  await expect(ensureDemoAccount()).resolves.toBeUndefined();
});

for (const { user, stateFile } of [
  { user: sharedUser, stateFile: AUTH_STATE_FILE },
  { user: applicationsUser, stateFile: APPLICATIONS_STATE_FILE },
  { user: documentsUser, stateFile: DOCUMENTS_STATE_FILE },
  { user: dashboardUser, stateFile: DASHBOARD_STATE_FILE },
]) {
  setup(`sign ${user.email} in`, async ({ page }) => {
    await signInWithMagicLink(page, user.email);

    await expect(
      page.getByRole("heading", { level: 1, name: messages.applications.title }),
    ).toBeVisible();
    await page.context().storageState({ path: stateFile });
  });
}
