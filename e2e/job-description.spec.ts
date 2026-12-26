import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { buildApplicationPath, routes } from "@/app/routes";
import type { CreateApplicationInput } from "@/domain/application/schema";
import { messages } from "@/ui/messages";
import { removeApplicationsById, seedApplication as seedFor } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";

const form = messages.applications.form;
const t = form.jobDescription;

// Set by the attacks below if anything in the description ever runs.
const ATTACK_FLAG = "__jobDescriptionAttack";

const ROTATED = "180deg";
const UPRIGHT = "none";

// Taller than the cut at every width.
const longDescription = Array.from(
  { length: 40 },
  (_, index) => `Paragraph ${index + 1}: we build logistics software and ship it every day.`,
).join("\n\n");

const widths = [
  {
    name: "wide",
    width: 1280,
    // The page's content is scaled by 1.2 here.
    cutHeight: 520 * 1.2,
    textareaHeight: 360 * 1.2,
    tabHeight: 30 * 1.2,
    isSwitchFullWidth: false,
  },
  {
    name: "medium",
    width: 800,
    cutHeight: 520,
    textareaHeight: 360,
    tabHeight: 38,
    isSwitchFullWidth: false,
  },
  {
    name: "narrow",
    width: 390,
    cutHeight: 440,
    textareaHeight: 320,
    tabHeight: 38,
    isSwitchFullWidth: true,
  },
];

function getPanel(page: Page, title: string) {
  return page.locator("details", { has: page.locator("summary", { hasText: title }) });
}

function getSummary(page: Page, title: string) {
  return getPanel(page, title).locator("summary");
}

function getChevron(page: Page, title: string) {
  return getSummary(page, title).locator("svg.lucide-chevron-down");
}

function getTab(page: Page, name: string) {
  return page.getByRole("tab", { name });
}

function getTextarea(page: Page) {
  return page.getByRole("textbox", { name: t.label });
}

async function measureHeight(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("not rendered");
  }
  return box.height;
}

async function readAttackFlag(page: Page) {
  return page.evaluate((flag) => (window as unknown as Record<string, unknown>)[flag], ATTACK_FLAG);
}

test.describe("job description", () => {
  test.use({ storageState: AUTH_STATE_FILE });

  // The user is shared with parallel tests, so each removes only what it seeded.
  let seeded: string[] = [];
  async function seedApplication(page: Page, input: Partial<CreateApplicationInput> = {}) {
    const id = await seedFor(page.request, {
      companyName: `Description Corp ${randomUUID().slice(0, 8)}`,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-09-01T00:00:00.000Z"),
      ...input,
    });
    seeded.push(id);
    return id;
  }

  test.afterEach(async () => {
    await removeApplicationsById(seeded);
    seeded = [];
  });

  test("a panel shows whether it holds data and whether it is open", async ({ page }) => {
    await page.goto(routes.newApplication);
    const summary = getSummary(page, t.title);
    const addMark = summary.getByText(form.panel.add);
    const chevron = getChevron(page, t.title);

    // Empty, closed: the add icon alone.
    await expect(addMark).toBeAttached();
    await expect(addMark).toBeVisible();
    await expect(chevron).toBeHidden();

    // Empty, open: a chevron pointing up, the add icon gone.
    await summary.click();
    await expect(addMark).toBeHidden();
    await expect(chevron).toBeVisible();
    await expect(chevron).toHaveCSS("rotate", ROTATED);

    await getTextarea(page).fill("Some text");

    // Has data, open: a chevron pointing up.
    await expect(addMark).not.toBeAttached();
    await expect(chevron).toHaveCSS("rotate", ROTATED);

    // Has data, closed: a chevron pointing down.
    await summary.click();
    await expect(chevron).toBeVisible();
    await expect(chevron).toHaveCSS("rotate", UPRIGHT);
  });

  test("salary and contact count as empty until they hold an amount or some text", async ({
    page,
  }) => {
    await page.goto(routes.newApplication);
    const salarySummary = getSummary(page, form.salary.title);

    await expect(salarySummary.getByText(form.panel.add)).toBeVisible();
    await expect(getSummary(page, form.contact.title).getByText(form.panel.add)).toBeVisible();
    await expect(getChevron(page, form.paste.title)).toBeVisible();

    await salarySummary.click();
    await page.getByRole("combobox", { name: form.salary.period }).selectOption("month");
    await salarySummary.click();
    await expect(salarySummary.getByText(form.panel.add)).toBeVisible();

    await salarySummary.click();
    await page.getByRole("textbox", { name: form.salary.amounts.asked.from }).fill("5000");
    await salarySummary.click();
    await expect(salarySummary.getByText(form.panel.add)).not.toBeAttached();
    await expect(getChevron(page, form.salary.title)).toHaveCSS("rotate", UPRIGHT);
  });

  test("an empty description opens for editing, with Read inactive until there is text", async ({
    page,
  }) => {
    await page.goto(routes.newApplication);
    await getSummary(page, t.title).click();
    const read = getTab(page, t.read);

    await expect(getTab(page, t.edit)).toHaveAttribute("aria-selected", "true");
    await expect(read).toHaveAttribute("aria-disabled", "true");
    const textareaHeight = await measureHeight(getTextarea(page));

    await read.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await expect(getTab(page, t.edit)).toHaveAttribute("aria-selected", "true");
    await expect(getTextarea(page)).toBeVisible();

    await getTextarea(page).pressSequentially("A");
    await expect(read).not.toHaveAttribute("aria-disabled");
    expect(await measureHeight(getTextarea(page))).toBe(textareaHeight);
  });

  test("switches between reading and editing without changing or saving anything", async ({
    page,
  }) => {
    const jobDescription = "## The role\n\nWe build **payments**.";
    const id = await seedApplication(page, { jobDescription });
    await page.goto(buildApplicationPath(id));
    await getSummary(page, t.title).click();

    await expect(getTab(page, t.read)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "The role" })).toBeVisible();

    await getTab(page, t.edit).click();
    await expect(getTextarea(page)).toHaveValue(jobDescription);
    await expect(page.getByRole("button", { name: form.saveChanges })).toBeDisabled();

    await getTab(page, t.read).click();
    await expect(page.getByText("payments")).toBeVisible();
    await expect(page.getByRole("button", { name: form.saveChanges })).toBeDisabled();
  });

  test("saved text is rendered after a reload", async ({ page }) => {
    const id = await seedApplication(page);
    await page.goto(buildApplicationPath(id));
    await getSummary(page, t.title).click();

    await getTextarea(page).fill("### Stack\n\n- **Go**\n- Kafka\n\nFirst line\nsecond line");
    await page.getByRole("button", { name: form.saveChanges }).click();
    await expect(page.getByText(form.saved)).toBeVisible();

    await page.reload();
    const panel = getPanel(page, t.title);
    await expect(page.getByRole("heading", { name: "Stack" })).toBeHidden();
    await getSummary(page, t.title).click();

    await expect(getTab(page, t.read)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { level: 4, name: "Stack" })).toBeVisible();
    await expect(panel.getByRole("listitem")).toHaveText(["Go", "Kafka"]);
    await expect(panel.locator("strong")).toHaveText("Go");
    await expect(panel.locator("p br")).toHaveCount(1);
  });

  test("saving a form opened earlier keeps a description written since", async ({ page }) => {
    const id = await seedApplication(page);
    await page.goto(buildApplicationPath(id));
    const elsewhere = await page.context().newPage();
    await elsewhere.goto(buildApplicationPath(id));
    await getSummary(elsewhere, t.title).click();
    await getTextarea(elsewhere).fill("Written elsewhere");
    await elsewhere.getByRole("button", { name: form.saveChanges }).click();
    await expect(elsewhere.getByText(form.saved)).toBeVisible();

    await page.getByRole("textbox", { name: form.labels.notes }).fill("Called back");
    await page.getByRole("button", { name: form.saveChanges }).click();
    await expect(page.getByText(form.saved)).toBeVisible();

    // The form shows it at once, so that the next save does not replace it unseen.
    await getSummary(page, t.title).click();
    await expect(getTextarea(page)).toHaveValue("Written elsewhere");
    await expect(page.getByRole("button", { name: form.saveChanges })).toBeDisabled();

    await page.reload();
    await getSummary(page, t.title).click();
    await expect(page.getByText("Written elsewhere")).toBeVisible();
    await expect(page.getByRole("textbox", { name: form.labels.notes })).toHaveValue("Called back");
  });

  test("the applications list does not send descriptions to the browser", async ({ page }) => {
    const marker = randomUUID();
    const companyName = `List Corp ${marker.slice(0, 8)}`;
    await seedApplication(page, { companyName, jobDescription: `Secret ${marker}` });

    const response = await page.goto(routes.applications);
    const html = (await response?.text()) ?? "";

    expect(html).toContain(companyName);
    expect(html).not.toContain(marker);
  });

  test("a long text is cut until shown in full", async ({ page }) => {
    const id = await seedApplication(page, { jobDescription: longDescription });
    await page.goto(buildApplicationPath(id));
    await getSummary(page, t.title).click();
    const view = page.getByRole("tabpanel");
    const showAll = page.getByRole("button", { name: t.showAll });

    await expect(showAll).toHaveAttribute("aria-expanded", "false");
    const cutHeight = await measureHeight(view);

    await showAll.click();
    const showLess = page.getByRole("button", { name: t.showLess });
    await expect(showLess).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => measureHeight(view)).toBeGreaterThan(cutHeight * 2);

    await showLess.click();
    await expect(page.getByRole("button", { name: t.showAll })).toBeVisible();
    await expect.poll(() => measureHeight(view)).toBe(cutHeight);
    await expect(getSummary(page, t.title)).toBeInViewport();
  });

  for (const { title, reducedMotion, duration } of [
    { title: "a panel slides open", reducedMotion: "no-preference", duration: "0.2s" },
    {
      title: "a panel opens at once when less motion is asked for",
      reducedMotion: "reduce",
      duration: "0s",
    },
  ] as const) {
    test(title, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto(routes.newApplication);

      const transition = await getPanel(page, t.title).evaluate(
        (panel) => getComputedStyle(panel, "::details-content").transitionDuration,
      );

      expect(transition.split(", ")[0]).toBe(duration);
    });
  }

  test("a short text shows whole, without the button", async ({ page }) => {
    const id = await seedApplication(page, { jobDescription: "Two lines.\nThat is all." });
    await page.goto(buildApplicationPath(id));
    await getSummary(page, t.title).click();

    await expect(page.getByText("That is all.")).toBeVisible();
    await expect(page.getByRole("button", { name: t.showAll })).not.toBeAttached();
  });

  test.describe("written to attack the page", () => {
    let dialogs: string[] = [];

    test.beforeEach(({ page }) => {
      dialogs = [];
      page.on("dialog", (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
      });
    });

    test.afterEach(() => {
      expect(dialogs).toEqual([]);
    });

    test("script-shaped text stays text and does not run", async ({ page }) => {
      const attack = [
        `<script>window.${ATTACK_FLAG} = "script"</script>`,
        `<img src="x" onerror="window.${ATTACK_FLAG} = 'img'">`,
        `<svg onload="window.${ATTACK_FLAG} = 'svg'"></svg>`,
        `<iframe srcdoc="<script>parent.${ATTACK_FLAG} = 'iframe'</script>"></iframe>`,
        `![pixel](https://tracker.invalid/pixel.gif)`,
      ].join("\n\n");
      const id = await seedApplication(page, { jobDescription: attack });
      const requestedHosts: string[] = [];
      page.on("request", (request) => requestedHosts.push(new URL(request.url()).host));
      await page.goto(buildApplicationPath(id));
      await getSummary(page, t.title).click();
      const view = page.getByRole("tabpanel");

      await expect(view).toContainText(`<script>window.${ATTACK_FLAG} = "script"</script>`);
      await expect(view).toContainText("onerror=");
      await expect(view.locator("script, img, svg, iframe")).toHaveCount(0);
      expect(await readAttackFlag(page)).toBeUndefined();
      expect(requestedHosts).not.toContain("tracker.invalid");
    });

    test("a link whose address carries code does nothing when followed", async ({ page }) => {
      const attack = [
        `[Apply here](javascript:window.${ATTACK_FLAG}='link')`,
        `[Mixed case](JaVaScRiPt:window.${ATTACK_FLAG}='mixed')`,
        `[Data](data:text/html,<script>alert(1)</script>)`,
      ].join("\n\n");
      const id = await seedApplication(page, { jobDescription: attack });
      await page.goto(buildApplicationPath(id));
      const address = page.url();
      await getSummary(page, t.title).click();
      const view = page.getByRole("tabpanel");

      await expect(view.getByRole("link")).toHaveCount(0);
      for (const text of ["Apply here", "Mixed case", "Data"]) {
        await view.getByText(text).click();
      }

      expect(page.url()).toBe(address);
      expect(page.context().pages()).toHaveLength(1);
      expect(await readAttackFlag(page)).toBeUndefined();
    });
  });

  for (const { name, width, cutHeight, textareaHeight, tabHeight, isSwitchFullWidth } of widths) {
    test.describe(`at the ${name} width`, () => {
      test.use({ viewport: { width, height: 900 } });

      test("the panel keeps its sizes and the page does not scroll sideways", async ({ page }) => {
        const id = await seedApplication(page, { jobDescription: longDescription });
        await page.goto(buildApplicationPath(id));
        await getSummary(page, t.title).click();
        const sheet = page.getByRole("tabpanel").locator("> div > div").first();

        await expect(page.getByRole("button", { name: t.showAll })).toBeVisible();
        expect(await measureHeight(sheet)).toBeCloseTo(cutHeight, 0);
        expect(await measureHeight(getTab(page, t.read))).toBeCloseTo(tabHeight, 0);
        const tablistWidth = (await page.getByRole("tablist").boundingBox())?.width ?? 0;
        const panelWidth = (await getPanel(page, t.title).boundingBox())?.width ?? 0;
        expect(tablistWidth > panelWidth / 2).toBe(isSwitchFullWidth);

        await getTab(page, t.edit).click();
        expect(await measureHeight(getTextarea(page))).toBeCloseTo(textareaHeight, 0);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });
    });
  }
});
