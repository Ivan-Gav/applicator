import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { buildApplicationPath, routes } from "@/app/routes";
import { messages } from "@/ui/messages";
import { moveApplication, removeApplicationsById, seedApplication } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";
import { isAt } from "./support/urls";

const t = messages.applications;
const form = t.form;
const readOnly = messages.readOnly;

// Pages scroll at once instead of smoothly, so positions can be read right after.
test.use({ contextOptions: { reducedMotion: "reduce" } });

let seeded: string[] = [];

test.afterEach(async () => {
  await removeApplicationsById(seeded);
  seeded = [];
});

// With a history long enough to push the form below a phone's first screen.
async function seedLongApplication(page: Page): Promise<string> {
  const id = await seedApplication(page.request, {
    companyName: `Sticky ${randomUUID().slice(0, 8)}`,
    positionTitle: "Engineer",
    status: "applied",
    appliedAt: new Date("2026-08-31T22:00:00.000Z"),
    salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
    contact: { name: "Jane Doe", email: "jane@example.com" },
  });
  seeded.push(id);
  const statuses = ["screening", "interview", "assignment", "interview", "offer"] as const;
  for (const [index, status] of statuses.entries()) {
    await moveApplication(id, status, new Date(Date.UTC(2026, 9, index + 1)));
  }
  return id;
}

// The block has no role or name of its own; it is what holds both buttons.
function getActions(page: Page): Locator {
  return page
    .locator("form > div")
    .filter({ has: page.getByRole("link", { name: t.back, exact: true }) });
}

function scrollPageTo(page: Page, position: "top" | "middle" | "end") {
  return page.evaluate((target) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, { top: 0, middle: max / 2, end: max }[target]);
  }, position);
}

// The block's place in the viewport and the look of its surface, the element inside it.
function readActions(actions: Locator) {
  return actions.evaluate((element) => {
    const { top, bottom, left, width, height } = element.getBoundingClientRect();
    const surface = element.firstElementChild ?? element;
    const { backgroundColor, borderColor, borderRadius, boxShadow, opacity } =
      getComputedStyle(surface);
    const hit = document.elementFromPoint(left + width / 2, top + 4);
    return {
      top,
      bottom,
      isOnTop: element.contains(hit),
      look: { left, width, height, backgroundColor, borderColor, borderRadius, boxShadow, opacity },
    };
  });
}

// Stuck, the block takes the header's background; in its own place, a panel's.
async function readBackgrounds(page: Page) {
  return {
    header: await page
      .getByRole("banner")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
    panel: await page
      .locator("details")
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  };
}

// The surface's background changes with a transition, so a scroll is followed by a wait for its end.
async function expectBackground(actions: Locator, color: string) {
  await expect.poll(async () => (await readActions(actions)).look.backgroundColor).toBe(color);
}

async function expectAboveFooter(page: Page, actions: Locator) {
  const footer = page.getByRole("contentinfo");
  // The scroll position is whole pixels, the page's height is not.
  await expect(footer).toBeInViewport({ ratio: 0.99 });
  const footerBox = await footer.boundingBox();
  const { bottom } = await readActions(actions);
  expect(bottom).toBeLessThanOrEqual(footerBox?.y ?? 0);
}

// Enables saving, which takes a change. Repeated, as hydration drops text typed before it.
async function changeField(field: Locator, save: Locator) {
  await expect(async () => {
    await field.fill("");
    await field.fill("Changed");
    await expect(save).toBeEnabled({ timeout: 500 });
  }).toPass();
}

// Presses Tab until `target` has focus. Returns the controls on the way that the block covered.
async function tabTo(page: Page, target: Locator, actions: Locator): Promise<string[]> {
  const covered: string[] = [];
  for (let presses = 0; presses < 60; presses++) {
    const { top } = await readActions(actions);
    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      const { top: elementTop = 0, bottom = 0 } = element?.getBoundingClientRect() ?? {};
      // Of a textarea the browser reveals only the caret's line, here the first.
      const firstLineBottom = elementTop + 33;
      return {
        label: element?.id || element?.textContent || "",
        bottom: element?.tagName === "TEXTAREA" ? firstLineBottom : bottom,
      };
    });
    if (focused.bottom > top) {
      covered.push(focused.label);
    }
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      break;
    }
  }
  return covered;
}

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const sizes = [
  { name: "the smallest phone", width: 320, height: 640 },
  { name: "narrow", width: 390, height: 844 },
  { name: "narrow with the on-screen keyboard open", width: 390, height: 420 },
  { name: "medium", width: 768, height: 1024 },
  { name: "wide", width: 1280, height: 800 },
];

for (const { name, width, height } of sizes) {
  test.describe(`on ${name}, ${width}x${height}`, () => {
    test.use({ storageState: AUTH_STATE_FILE, viewport: { width, height } });

    for (const { formName, submitLabel, preparePath } of [
      {
        formName: "edit",
        submitLabel: form.saveChanges,
        preparePath: async (page: Page) => buildApplicationPath(await seedLongApplication(page)),
      },
      {
        formName: "new application",
        submitLabel: form.submit,
        preparePath: () => Promise.resolve(routes.newApplication),
      },
    ]) {
      test(`the ${formName} form's actions stay on screen and end above the footer`, async ({
        page,
      }) => {
        await page.goto(await preparePath(page));
        const actions = getActions(page);
        const save = actions.getByRole("button", { name: submitLabel });
        await expect(save).toBeVisible();
        const { header, panel } = await readBackgrounds(page);

        const looks = [];
        for (const position of ["top", "middle"] as const) {
          await scrollPageTo(page, position);
          await expectBackground(actions, header);
          const { bottom, isOnTop, look } = await readActions(actions);
          expect(bottom).toBeCloseTo(height, 0);
          expect(isOnTop).toBe(true);
          looks.push(look);
        }
        await expectNoViolations(page);

        await scrollPageTo(page, "end");
        await expectAboveFooter(page, actions);
        await expectBackground(actions, panel);
        looks.push((await readActions(actions)).look);
        expect(looks[1]).toEqual(looks[0]);
        expect(looks[2]).toEqual({ ...looks[0], backgroundColor: panel });
        await expectNoViolations(page);

        for (const control of [save, actions.getByRole("link")]) {
          expect(
            await control.evaluate((element) => element.scrollWidth - element.clientWidth),
          ).toBeLessThanOrEqual(0);
        }
      });
    }

    test("the keyboard reaches every control clear of the actions, which come last", async ({
      page,
    }) => {
      await page.goto(buildApplicationPath(await seedLongApplication(page)));
      const actions = getActions(page);
      const save = actions.getByRole("button", { name: form.saveChanges });
      const notes = page.getByRole("textbox", { name: form.labels.notes });
      await changeField(notes, save);
      await scrollPageTo(page, "top");
      await page.getByRole("textbox", { name: form.labels.companyName }).focus();

      const covered = await tabTo(page, save, actions);
      await expect(save).toBeFocused();
      expect(covered).toEqual([]);
      await page.keyboard.press("Tab");
      await expect(actions.getByRole("link")).toBeFocused();

      // A note growing under the caret pushes the page up, not itself under the block.
      await notes.focus();
      await page.keyboard.press("ControlOrMeta+End");
      for (let line = 0; line < 30; line++) {
        await page.keyboard.press("Enter");
      }
      const notesBottom = await notes.evaluate((element) => element.getBoundingClientRect().bottom);
      expect(notesBottom).toBeLessThanOrEqual((await readActions(actions)).top);

      // Focus on a button already on screen leaves the page where it is.
      await scrollPageTo(page, "middle");
      const scrolledTo = await page.evaluate(() => window.scrollY);
      await save.focus();
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolledTo);
    });
  });
}

test.describe("with a stored session", () => {
  test.use({ storageState: AUTH_STATE_FILE });

  for (const width of [390, 1280]) {
    test.describe(`in the dark theme at ${width}px`, () => {
      test.use({ colorScheme: "dark", viewport: { width, height: 800 } });

      test("the actions pass the accessibility check, stuck and in their own place", async ({
        page,
      }) => {
        await page.goto(buildApplicationPath(await seedLongApplication(page)));
        await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
        const actions = getActions(page);
        const save = actions.getByRole("button", { name: form.saveChanges });
        await changeField(page.getByRole("textbox", { name: form.labels.notes }), save);
        const { header, panel } = await readBackgrounds(page);

        await scrollPageTo(page, "middle");
        await expectBackground(actions, header);
        await expectNoViolations(page);

        await scrollPageTo(page, "end");
        await expectBackground(actions, panel);
        await expectNoViolations(page);
      });
    });
  }

  test("a failed save started at the top of the form is shown", async ({ page }) => {
    await page.goto(buildApplicationPath(await seedLongApplication(page)));
    const save = page.getByRole("button", { name: form.saveChanges });
    const company = page.getByRole("textbox", { name: form.labels.companyName });
    await changeField(company, save);
    await page.route("**/applications/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await scrollPageTo(page, "top");
    await save.click();

    const failure = page.getByRole("alert").filter({ hasText: form.saveFailed });
    await expect(failure).toBeInViewport({ ratio: 1 });
    const failureBottom = await failure.evaluate(
      (element) => element.getBoundingClientRect().bottom,
    );
    expect(failureBottom).toBeLessThanOrEqual((await readActions(getActions(page))).top);
  });

  test("the page asks the on-screen keyboard to shrink it", async ({ page }) => {
    await page.goto(routes.newApplication);

    await expect(page.locator("meta[name=viewport]")).toHaveAttribute(
      "content",
      /interactive-widget=resizes-content/,
    );
  });
});

for (const { width, height } of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
]) {
  test.describe(`in the demo at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("the message at the save button is fully visible in both positions", async ({ page }) => {
      await page.goto(routes.home);
      await page.getByRole("button", { name: messages.home.openDemo }).click();
      await expect(page).toHaveURL(isAt(routes.applications));
      await page.goto(buildApplicationPath(await seedLongApplication(page)));
      const save = page.getByRole("button", { name: form.saveChanges });
      const company = page.getByRole("textbox", { name: form.labels.companyName });
      await changeField(company, save);

      const message = page.getByRole("dialog", { name: readOnly.title });
      for (const position of ["middle", "end"] as const) {
        await scrollPageTo(page, position);
        const scrolledTo = await page.evaluate(() => window.scrollY);
        await save.click();
        await expect(message).toBeInViewport({ ratio: 1 });
        // Every point of it is its own: neither the block nor the header paints over it.
        await expect
          .poll(() =>
            message.evaluate((element) => {
              const { left, top, width: w, height: h } = element.getBoundingClientRect();
              for (let x = 8; x < w - 8; x += 8) {
                for (let y = 8; y < h - 8; y += 8) {
                  const hit = document.elementFromPoint(left + x, top + y);
                  // The badge of `next dev` is not part of the app.
                  if (hit?.tagName !== "NEXTJS-PORTAL" && !element.contains(hit)) {
                    return false;
                  }
                }
              }
              return true;
            }),
          )
          .toBe(true);
        await message.getByRole("button", { name: readOnly.gotIt }).click();
        await expect(message).toBeHidden();
        await expect(save).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(scrolledTo);
      }
    });
  });
}
