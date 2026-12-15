import { expect, test } from "@playwright/test";
import { routes } from "@/app/routes";
import { messages } from "@/ui/messages";
import { isAt } from "./support/urls";

const home = messages.home;
const form = messages.applications.form;
const readOnly = messages.readOnly;

// The demo account is read-only: the setup project makes it locally, seed-demo in production.
test("a visitor enters the demo from the landing page, is told nothing is saved, and leaves", {
  tag: "@production-safe",
}, async ({ page }) => {
  await page.goto(routes.home);
  await page.getByRole("button", { name: home.openDemo }).click();

  await expect(page).toHaveURL(isAt(routes.applications));
  await expect(page.getByRole("button", { name: new RegExp(readOnly.band.mode) })).toBeVisible();

  await page.getByRole("link", { name: messages.applications.add }).click();
  await expect(page).toHaveURL(isAt(routes.newApplication));
  // Disabled until hydration, which would overwrite anything typed before it.
  const create = page.getByRole("button", { name: form.submit });
  await expect(create).toBeEnabled();
  await page.getByRole("textbox", { name: form.labels.companyName }).fill("Never Saved GmbH");
  await page.getByRole("textbox", { name: form.labels.positionTitle }).fill("Engineer");
  await create.click();

  const explanation = page.getByRole("dialog", { name: readOnly.title });
  await expect(explanation).toBeVisible();
  await expect(explanation).toBeFocused();
  await expect(page).toHaveURL(isAt(routes.newApplication));

  await page.getByRole("button", { name: readOnly.band.leave }).click();

  await expect(page).toHaveURL(isAt(routes.home));
  await expect(page.getByRole("heading", { level: 1, name: home.headline })).toBeVisible();
});
