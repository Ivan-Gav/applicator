import { expect, type Page, test } from "@playwright/test";
import { buildDashboardPath, routes } from "@/app/routes";
import { ChartSeries, ChartStep, defaultDashboardQuery } from "@/domain/application/dashboard";
import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { messages } from "@/ui/messages";
import {
  archiveApplicationById,
  moveApplication,
  removeApplications,
  seedApplication,
} from "./support/applications";
import { DASHBOARD_STATE_FILE } from "./support/auth";
import { isAt } from "./support/urls";

const t = messages.dashboard;

test.use({ storageState: DASHBOARD_STATE_FILE });
// One user for the whole file, emptied before each test: one at a time.
test.describe.configure({ mode: "default" });

const getDaysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

/**
 * Four sent, one draft, one archived. Answered after 5 days (then interviewed
 * twice) and after 7 days; one waits past the long-wait mark; the archived
 * one was answered after 3 days.
 */
async function seedSearch(page: Page) {
  const seedSentApplication = (companyName: string, days: number) =>
    seedApplication(
      page.request,
      { companyName, positionTitle: "Engineer", status: "applied", appliedAt: getDaysAgo(days) },
      getDaysAgo(days),
    );

  const interviewed = await seedSentApplication("Interviewed", 50);
  await moveApplication(interviewed, "screening", getDaysAgo(45));
  await moveApplication(interviewed, "interview", getDaysAgo(40));
  await moveApplication(interviewed, "interview", getDaysAgo(30));
  const rejected = await seedSentApplication("Rejected", 20);
  await moveApplication(rejected, "rejected", getDaysAgo(13));
  await seedSentApplication("Fresh", 10);
  await seedSentApplication("Silent", LONG_WAIT_DAYS + 20);
  await seedApplication(page.request, { companyName: "Draft", positionTitle: "Engineer" });
  const archived = await seedSentApplication("Archived", 15);
  await moveApplication(archived, "rejected", getDaysAgo(12));
  await archiveApplicationById(archived, getDaysAgo(11));
}

function getCard(page: Page, title: string) {
  return page.getByRole("region", { name: title });
}

test.beforeEach(async ({ page }) => {
  await removeApplications(page.request);
});

test("the dashboard shows the headline numbers of the seeded search, from the header's link", async ({
  page,
}) => {
  await seedSearch(page);
  await page.goto(routes.applications);

  await page
    .getByRole("navigation", { name: messages.nav.label })
    .getByRole("link", {
      name: messages.nav.dashboard,
    })
    .click();

  await expect(page).toHaveURL(isAt(routes.dashboard));
  await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeAttached();
  await expect(getCard(page, t.summary.title)).toContainText(t.summary.sentAndDrafts(4, 1));
  const firstResponse = getCard(page, t.firstResponse.title);
  await expect(firstResponse.getByText("6", { exact: true })).toBeVisible();
  await expect(firstResponse).toContainText(t.firstResponse.answers(2));
  await expect(
    page.getByRole("img", {
      name: t.overTime.description(ChartStep.Week, [
        { label: t.overTime.series[ChartSeries.Sent], total: 4 },
        { label: t.overTime.series[ChartSeries.Interviews], total: 2 },
        { label: t.overTime.series[ChartSeries.Rejections], total: 1 },
      ]),
    }),
  ).toBeVisible();
  const waiting = getCard(page, t.waiting.title);
  await expect(waiting.getByRole("link")).toHaveCount(3);
  await expect(
    waiting.getByRole("link", {
      name: t.waiting.rowLabel({ companyName: "Silent", positionTitle: "Engineer" }),
    }),
  ).toBeVisible();
});

test("counting the archive is kept in the URL and survives a reload", async ({ page }) => {
  await seedSearch(page);
  await page.goto(routes.dashboard);
  const summary = getCard(page, t.summary.title);
  await expect(summary).toContainText(t.summary.sentAndDrafts(4, 1));

  await page.getByRole("checkbox", { name: t.period.includeArchived }).check();

  await expect(summary).toContainText(t.summary.sentAndDrafts(5, 1));
  await expect(page).toHaveURL(
    isAt(buildDashboardPath({ ...defaultDashboardQuery, shouldIncludeArchived: true })),
  );
  await page.reload();
  await expect(summary).toContainText(t.summary.sentAndDrafts(5, 1));
  await expect(getCard(page, t.firstResponse.title)).toContainText(t.firstResponse.answers(3));
});

test("the chart's tooltip does not move to another date when the step changes", async ({
  page,
}) => {
  await seedApplication(page.request, {
    companyName: "Tooltip Corp",
    positionTitle: "Engineer",
    status: "applied",
    appliedAt: getDaysAgo(300),
  });
  await page.goto(routes.dashboard);
  const card = page.getByRole("region", { name: t.overTime.title });
  const month = card.getByRole("button", { name: t.overTime.steps.month });
  await expect(month).toBeEnabled();
  const chart = card.getByRole("img");
  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  await page.mouse.move((box?.x ?? 0) + 160, (box?.y ?? 0) + 60);
  const tooltip = card.locator(".shadow-md");
  await expect(tooltip).toBeVisible();

  await month.press("Enter");

  await expect(month).toHaveAttribute("aria-pressed", "true");
  await expect(tooltip).toBeHidden();
});
