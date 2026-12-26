import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { buildApplicationPath, routes } from "@/app/routes";
import { messages } from "@/ui/messages";
import { removeApplicationsById, seedApplication } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";
import { isAt } from "./support/urls";

const t = messages.applications;
const { labels, salary, contact, jobDescription } = t.form;

const HEIGHT = 900;
const FIELD_HEIGHT = 36;

// Panels open and pages scroll at once, so positions can be read right after.
test.use({ storageState: AUTH_STATE_FILE, contextOptions: { reducedMotion: "reduce" } });

async function measure(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("not rendered");
  }
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

function getField(page: Page, label: string) {
  return page.getByLabel(label, { exact: true });
}

function getPanel(page: Page, title: string) {
  return page.locator("details", { has: page.locator("summary", { hasText: title }) });
}

// The labels in reading order, those whose controls start at one height in one row.
async function readRows(page: Page, fieldLabels: readonly string[]): Promise<string[][]> {
  const rows: { y: number; labels: string[] }[] = [];
  for (const label of fieldLabels) {
    const { y } = await measure(getField(page, label));
    const lastRow = rows.at(-1);
    if (lastRow !== undefined && Math.abs(lastRow.y - y) < 2) {
      lastRow.labels.push(label);
    } else {
      rows.push({ y, labels: [label] });
    }
  }
  expect(rows.map(({ y }) => y)).toEqual(rows.map(({ y }) => y).toSorted((a, b) => a - b));
  return rows.map((row) => row.labels);
}

const fieldOrder = [
  labels.companyName,
  labels.positionTitle,
  labels.seniority,
  labels.status,
  labels.appliedAt,
  labels.city,
  labels.country,
  labels.workMode,
  labels.channel,
  labels.source,
  labels.sourceUrl,
  labels.applicationUrl,
  labels.notes,
];

test("the content grows with the column as the window is resized, and the header does not", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: HEIGHT });
  await page.goto(routes.newApplication);
  const country = getField(page, labels.country);
  const heading = page.getByRole("heading", { level: 1 });
  const headerHeight = (await measure(page.getByRole("banner"))).height;

  for (const { width, contentWidth, scale } of [
    { width: 1920, contentWidth: 1152, scale: 1.2 },
    { width: 1200, contentWidth: 1152, scale: 1.2 },
    { width: 1100, contentWidth: 1052, scale: 1052 / 960 },
    { width: 1024, contentWidth: 976, scale: 976 / 960 },
  ]) {
    await page.setViewportSize({ width, height: HEIGHT });

    await expect
      .poll(async () => (await measure(country)).height)
      .toBeCloseTo(FIELD_HEIGHT * scale, 0);
    const headingBox = await measure(heading);
    expect(headingBox.width).toBeCloseTo(contentWidth, 0);
    expect(headingBox.x).toBeCloseTo((width - contentWidth) / 2, 0);
    expect((await measure(page.getByRole("banner"))).height).toBe(headerHeight);
  }

  // Below wide the fields are 44px for touch, not scaled.
  await page.setViewportSize({ width: 1023, height: HEIGHT });
  await expect.poll(async () => (await measure(country)).height).toBe(44);
});

for (const { width, rows } of [
  {
    width: 1280,
    rows: [
      [labels.companyName, labels.positionTitle, labels.seniority],
      [labels.status, labels.appliedAt],
      [labels.city, labels.country, labels.workMode, labels.channel],
      [labels.source, labels.sourceUrl, labels.applicationUrl],
      [labels.notes],
    ],
  },
  {
    width: 768,
    rows: [
      [labels.companyName],
      [labels.positionTitle, labels.seniority],
      [labels.status, labels.appliedAt],
      [labels.city, labels.country],
      [labels.workMode, labels.channel],
      [labels.source],
      [labels.sourceUrl, labels.applicationUrl],
      [labels.notes],
    ],
  },
  { width: 390, rows: fieldOrder.map((label) => [label]) },
]) {
  test(`the form's fields stand in their rows at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await page.goto(routes.newApplication);

    expect(await readRows(page, fieldOrder)).toEqual(rows);
  });
}

test("salary ranges share one row on wide, and the profile URL sits beside the phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: HEIGHT });
  await page.goto(routes.newApplication);
  await getPanel(page, salary.title).locator("summary").click();
  await getPanel(page, contact.title).locator("summary").click();

  const { advertised, estimated, asked } = salary.amounts;
  const amountLabels = [advertised, estimated, asked].flatMap(({ from, to }) => [from, to]);
  expect(await readRows(page, amountLabels)).toEqual([amountLabels]);
  const widths = [];
  for (const label of amountLabels) {
    widths.push((await measure(getField(page, label))).width);
  }
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);

  const { name, role, email, phone, url } = contact.labels;
  expect(await readRows(page, [name, role, email, phone, url])).toEqual([
    [name, role, email],
    [phone, url],
  ]);
});

test.describe("on a stored application", () => {
  let seeded: string[] = [];

  test.afterEach(async () => {
    await removeApplicationsById(seeded);
    seeded = [];
  });

  async function openApplication(page: Page) {
    const id = await seedApplication(page.request, {
      companyName: `Wide ${randomUUID().slice(0, 8)}`,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-09-01T00:00:00.000Z"),
      jobDescription: "## The role\n\nWe build payments.",
    });
    seeded.push(id);
    await page.goto(buildApplicationPath(id));
  }

  test("the status menu opens under its tag, not scaled", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: HEIGHT });
    await openApplication(page);
    const tag = page.getByRole("main").locator("[aria-haspopup=menu]").first();
    await tag.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();

    const tagBox = await measure(tag);
    await expect.poll(async () => Math.abs((await measure(menu)).x - tagBox.x)).toBeLessThan(2);
    const gap = (await measure(menu)).y - tagBox.bottom;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(10);
  });

  for (const { width, fontSize } of [
    { width: 1280, fontSize: "18px" },
    { width: 768, fontSize: "14px" },
  ]) {
    test(`the description runs from side to side of its panel at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: HEIGHT });
      await openApplication(page);
      const panel = getPanel(page, jobDescription.title);
      await panel.locator("summary").click();
      const text = page.getByText("We build payments.");
      const sheet = page.getByRole("tabpanel").locator("> div > div").first();

      // The panel's border stays outside the sheet.
      const panelBox = await measure(panel);
      const sheetBox = await measure(sheet);
      expect(Math.abs(sheetBox.x - panelBox.x)).toBeLessThan(2);
      expect(Math.abs(sheetBox.right - panelBox.right)).toBeLessThan(2);
      const titleBox = await measure(panel.locator("summary"));
      expect(Math.abs((await measure(text)).x - titleBox.x)).toBeLessThan(1);
      await expect(text).toHaveCSS("font-size", fontSize);
    });
  }
});

test.describe("in the demo", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the read-only message opens beside the control, not scaled", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: HEIGHT });
    await page.goto(routes.home);
    await page.getByRole("button", { name: messages.home.openDemo }).click();
    await expect(page).toHaveURL(isAt(routes.applications));
    await page.goto(routes.newApplication);
    await getField(page, labels.companyName).fill("Acme");
    await getField(page, labels.positionTitle).fill("Engineer");
    const save = page.getByRole("button", { name: t.form.submit });
    await save.click();

    const message = page.getByRole("dialog", { name: messages.readOnly.title });
    await expect(message).toBeInViewport({ ratio: 1 });
    const saveBox = await measure(save);
    await expect.poll(async () => (await measure(message)).width).toBeCloseTo(300, 0);
    const messageBox = await measure(message);
    expect(Math.abs(messageBox.x - saveBox.x)).toBeLessThan(2);
    expect(saveBox.y - messageBox.bottom).toBeGreaterThan(0);
    expect(saveBox.y - messageBox.bottom).toBeLessThan(10);
  });
});
