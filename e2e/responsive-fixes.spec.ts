import { randomUUID } from "node:crypto";
import { expect, type Locator, test } from "@playwright/test";
import { routes } from "@/app/routes";
import { messages } from "@/ui/messages";
import { removeApplicationsById, seedApplication } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";
import { removeDocumentsById, seedDocument } from "./support/documents";
import { isAt } from "./support/urls";

const t = messages.applications;
const readOnly = messages.readOnly;

let seeded: string[] = [];

test.afterEach(async () => {
  await removeApplicationsById(seeded);
  seeded = [];
});

// Whether a tap anywhere on `target` lands on it: nothing paints over it.
function isUncovered(target: Locator): Promise<boolean> {
  return target.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    for (let x = 1; x < width; x += 8) {
      for (let y = 1; y < height; y += 8) {
        const hit = document.elementFromPoint(left + x, top + y);
        // The badge of `next dev` is not part of the app.
        if (hit?.tagName !== "NEXTJS-PORTAL" && !element.contains(hit)) {
          return false;
        }
      }
    }
    return true;
  });
}

test.describe("in the demo at 390px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the docked message covers the cards below, and the band is centred and easy to tap", async ({
    page,
  }) => {
    await page.goto(routes.home);
    await page.getByRole("button", { name: messages.home.openDemo }).click();
    await expect(page).toHaveURL(isAt(routes.applications));
    const companies = Array.from({ length: 8 }, () => `Cover ${randomUUID().slice(0, 8)}`);
    for (const companyName of companies) {
      seeded.push(
        await seedApplication(page.request, {
          companyName,
          positionTitle: "Engineer",
          status: "applied",
          appliedAt: new Date(),
        }),
      );
    }
    await page.reload();

    const mode = page.getByText(readOnly.band.mode, { exact: true });
    const leave = page.getByRole("button", { name: readOnly.band.leave });
    const [modeBox, leaveBox] = [await mode.boundingBox(), await leave.boundingBox()];
    const getMiddle = (box: typeof modeBox) => (box?.y ?? 0) + (box?.height ?? 0) / 2;
    expect(Math.abs(getMiddle(modeBox) - getMiddle(leaveBox))).toBeLessThanOrEqual(1);
    // The badge of `next dev` is not part of the app, and may be moved over the band.
    await page.evaluate(() => {
      for (const badge of document.querySelectorAll<HTMLElement>("nextjs-portal")) {
        badge.style.display = "none";
      }
    });
    // 44px around the 28px drawing: 7px past its edges still hits it.
    for (const past of [-7, (leaveBox?.height ?? 0) + 7]) {
      expect(
        await leave.evaluate((element, offset) => {
          const { left, top, width } = element.getBoundingClientRect();
          return document.elementFromPoint(left + width / 2, top + offset) === element;
        }, past),
      ).toBe(true);
    }

    const archive = page.getByRole("button", {
      name: new RegExp(`^${t.actions.archive}: `),
    });
    await expect(archive.first()).toBeEnabled();
    await archive.first().click();
    const message = page.getByRole("dialog", { name: readOnly.title });
    await expect(message).toBeVisible();
    await expect.poll(() => isUncovered(message)).toBe(true);
    await message.getByRole("button", { name: readOnly.gotIt }).click();
    await expect(message).toBeHidden();
  });
});

for (const { width, isTable } of [
  { width: 640, isTable: false },
  { width: 1023, isTable: false },
  { width: 1024, isTable: true },
]) {
  test.describe(`documents at ${width}px`, () => {
    test.use({ storageState: AUTH_STATE_FILE, viewport: { width, height: 800 } });

    let documentId = "";

    test.afterEach(async () => {
      await removeDocumentsById([documentId]);
    });

    test("show as cards below wide and as a table that fits on wide", async ({ page }) => {
      documentId = await seedDocument(page.request, {
        title: "Bewerbungsmappe Frontend",
        type: "application_pack",
        versions: 2,
      });
      await page.goto(routes.documents);
      const { title, sort } = messages.documents;

      await expect(page.getByRole("list", { name: title })).toBeVisible({ visible: !isTable });
      await expect(page.getByRole("combobox", { name: sort.label })).toBeVisible({
        visible: !isTable,
      });
      await expect(page.getByRole("table", { name: title })).toBeVisible({ visible: isTable });
      const overflow = await page
        .locator("[data-slot=table-container]")
        .evaluate((frame) => frame.scrollWidth - frame.clientWidth);
      expect(overflow).toBe(0);
    });
  });
}

for (const width of [640, 678, 1023]) {
  test.describe(`at ${width}px`, () => {
    test.use({ storageState: AUTH_STATE_FILE, viewport: { width, height: 800 } });

    test("the applications table fits its frame", async ({ page }) => {
      seeded.push(
        await seedApplication(page.request, {
          companyName: `Bundesagentur Arbeitsvermittlungsgesellschaft ${randomUUID().slice(0, 8)}`,
          positionTitle: "Senior Frontend Engineer",
          city: "Garmisch-Partenkirchen",
          status: "applied",
          appliedAt: new Date("2025-09-30T10:00:00.000Z"),
        }),
      );
      await page.goto(routes.applications);
      const table = page.getByRole("table", { name: t.title });
      await expect(table).toBeVisible();

      const overflow = await table.evaluate((element) => {
        const frame = element.closest("[data-slot=table-container]");
        return frame === null ? null : frame.scrollWidth - frame.clientWidth;
      });
      expect(overflow).toBe(0);
    });
  });
}
