import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { routes } from "@/app/routes";
import { messages } from "@/ui/messages";
import { removeApplicationsById, seedApplication } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";

const t = messages.nav;
// The smallest hit area a control may have on narrow.
const TOUCH_TARGET_PX = 44;

test.use({ storageState: AUTH_STATE_FILE, viewport: { width: 390, height: 844 } });

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function expectTouchSize(control: Locator) {
  const box = await control.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
  expect(box?.height).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
}

// Whether focus is on the menu button or inside the drawer.
function isFocusInDrawer(page: Page, drawerId: string) {
  return page.evaluate((id) => {
    const active = document.activeElement;
    const button = document.querySelector(`[aria-controls="${id}"]`);
    return active === button || document.getElementById(id)?.contains(active) === true;
  }, drawerId);
}

test.describe("on a narrow screen", () => {
  let seeded: string[] = [];

  test.afterEach(async () => {
    await removeApplicationsById(seeded);
    seeded = [];
  });

  test("the drawer holds focus, navigates to another screen, and passes the accessibility check", async ({
    page,
  }) => {
    // A card in the list, so the narrow list is checked too.
    seeded.push(
      await seedApplication(page.request, {
        companyName: `Drawer Corp ${randomUUID().slice(0, 8)}`,
        positionTitle: "Engineer",
        status: "applied",
        appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      }),
    );
    await page.goto(routes.applications);
    const header = page.getByRole("banner");
    const menuButton = header.getByRole("button", { name: t.menu.open });
    // The header's own links are gone on narrow: only the drawer holds them.
    await expect(header.getByRole("link", { name: t.documents })).toBeHidden();
    await expect(menuButton).toBeEnabled();
    await expectTouchSize(menuButton);

    await menuButton.click();
    const drawer = page.getByRole("dialog", { name: t.menu.drawer });
    await expect(drawer).toBeVisible();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");
    await expect(menuButton).toHaveAccessibleName(t.menu.close);
    const firstLink = drawer.getByRole("link", { name: t.applications });
    await expect(firstLink).toBeFocused();
    for (const link of await drawer.getByRole("link").all()) {
      await expectTouchSize(link);
    }

    // Round the drawer and back to the menu button, never onto the page behind.
    const drawerId = (await drawer.getAttribute("id")) ?? "";
    await expect(menuButton).toHaveAttribute("aria-controls", drawerId);
    const controlCount = (await drawer.locator("a[href], button:not(:disabled)").count()) + 1;
    for (let press = 0; press < controlCount + 1; press++) {
      await page.keyboard.press("Tab");
      expect(await isFocusInDrawer(page, drawerId)).toBe(true);
    }
    for (let press = 0; press < controlCount + 1; press++) {
      await page.keyboard.press("Shift+Tab");
      expect(await isFocusInDrawer(page, drawerId)).toBe(true);
    }

    await expectNoViolations(page);

    await drawer.getByRole("link", { name: t.documents }).click();
    await expect(page).toHaveURL((url) => url.pathname === routes.documents);
    await expect(drawer).toBeHidden();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: messages.documents.upload })).toBeVisible();

    // The header closes the open drawer without leaving the page: its empty part, then its logo.
    await menuButton.click();
    await expect(drawer).toBeVisible();
    await header.click({ position: { x: 250, y: 28 } });
    await expect(drawer).toBeHidden();
    const logo = header.getByRole("link", { name: messages.app.name });
    await menuButton.click();
    await expect(drawer).toBeVisible();
    await logo.click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL((url) => url.pathname === routes.documents);
    // Closed, the logo leads home again.
    await logo.click();
    await expect(page).toHaveURL((url) => url.pathname === routes.applications);
    await page.goto(routes.documents);
    await expect(page.getByRole("button", { name: messages.documents.upload })).toBeVisible();

    await expectNoViolations(page);
  });
});
