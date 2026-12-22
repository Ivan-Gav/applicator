import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { buildApplicationPath, buildSignInPath, routes } from "@/app/routes";
import { removeApplicationsById, seedApplication } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";
import { removeDocumentsById, seedDocument } from "./support/documents";

// Narrow at its smallest and at a common phone, medium, and wide.
const widths = [320, 390, 768, 1280];
const HEIGHT = 900;

// How far the page could scroll sideways: content wider than the viewport.
function measureSidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
}

const publicPages = [
  { name: "home page", path: routes.home },
  { name: "sign-in page", path: buildSignInPath() },
];

for (const width of widths) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: HEIGHT } });

    for (const { name, path } of publicPages) {
      test(`the ${name} does not scroll sideways`, { tag: "@production-safe" }, async ({
        page,
      }) => {
        await page.goto(path);

        expect(await measureSidewaysScroll(page)).toBe(0);
      });
    }

    test.describe("with a stored session", () => {
      test.use({ storageState: AUTH_STATE_FILE });

      let seededApplications: string[] = [];
      let seededDocuments: string[] = [];
      let applicationId = "";

      // Long values, so wrapping and truncation are tested, not only empty states.
      test.beforeEach(async ({ page }) => {
        const suffix = randomUUID().slice(0, 8);
        applicationId = await seedApplication(page.request, {
          companyName: `Bundesagentur für Arbeitsvermittlung ${suffix}`,
          positionTitle: "Senior Frontend Platform Engineer, Design Systems",
          status: "interview",
          appliedAt: new Date("2026-08-31T22:00:00.000Z"),
          city: "Garmisch-Partenkirchen",
          country: "Bosnia and Herzegovina",
          salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
          contact: { name: "Jane Doe", email: "jane.doe.recruiting@example.com" },
        });
        seededApplications.push(applicationId);
        seededDocuments.push(
          await seedDocument(page.request, {
            title: `Bewerbungsmappe Frontend Kestrel Robotics ${suffix}`,
            type: "application_pack",
            versions: 2,
          }),
        );
      });

      test.afterEach(async () => {
        await removeApplicationsById(seededApplications);
        await removeDocumentsById(seededDocuments);
        seededApplications = [];
        seededDocuments = [];
      });

      const signedInPages = [
        { name: "applications list", path: () => routes.applications },
        { name: "new application form", path: () => routes.newApplication },
        { name: "application page", path: () => buildApplicationPath(applicationId) },
        { name: "dashboard", path: () => routes.dashboard },
        { name: "documents list", path: () => routes.documents },
      ];

      for (const { name, path } of signedInPages) {
        test(`the ${name} does not scroll sideways`, async ({ page }) => {
          await page.goto(path());
          await expect(page.getByRole("main")).toBeVisible();

          expect(await measureSidewaysScroll(page)).toBe(0);
        });
      }
    });
  });
}
