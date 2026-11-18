import { expect, test as setup } from "@playwright/test";
import { messages } from "@/ui/messages";
import {
  applicationsStateFile,
  applicationsUser,
  authStateFile,
  dashboardStateFile,
  dashboardUser,
  documentsStateFile,
  documentsUser,
  sharedUser,
  signInWithMagicLink,
} from "./support/auth";
import { ensureDemoAccount } from "./support/demo";

setup("set up the demo account", async () => {
  await expect(ensureDemoAccount()).resolves.toBeUndefined();
});

for (const { user, stateFile } of [
  { user: sharedUser, stateFile: authStateFile },
  { user: applicationsUser, stateFile: applicationsStateFile },
  { user: documentsUser, stateFile: documentsStateFile },
  { user: dashboardUser, stateFile: dashboardStateFile },
]) {
  setup(`sign ${user.email} in`, async ({ page }) => {
    await signInWithMagicLink(page, user.email);

    await expect(
      page.getByRole("heading", { level: 1, name: messages.applications.title }),
    ).toBeVisible();
    await page.context().storageState({ path: stateFile });
  });
}
