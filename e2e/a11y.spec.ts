import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  ApplicationsView,
  buildApplicationPath,
  buildApplicationsPath,
  buildDocumentsPath,
  routes,
  buildSignInPath,
} from "@/app/routes";
import { ApplicationSort, defaultListQuery, SortDirection } from "@/domain/application/list";
import { defaultDocumentListQuery } from "@/domain/document/list";
import { documentTypes } from "@/domain/document/model";
import { SignInFailureReason } from "@/domain/user/model";
import { messages } from "@/ui/messages";
import { removeApplicationsById, seedApplication as seedFor } from "./support/applications";
import { AUTH_STATE_FILE } from "./support/auth";
import { removeDocumentsById, seedDocument } from "./support/documents";

const publicPages = [
  { name: "home page", path: routes.home },
  { name: "sign-in page", path: buildSignInPath() },
  {
    name: "sign-in page with a failure message",
    path: buildSignInPath({ reason: SignInFailureReason.VerifierMissing }),
  },
];

for (const { name, path } of publicPages) {
  test(`${name} has no accessibility violations`, { tag: "@production-safe" }, async ({ page }) => {
    await page.goto(path);

    const results = await new AxeBuilder({ page }).analyze();

    expect(results.violations).toEqual([]);
  });
}

const t = messages.applications;
const form = t.form;

// The shared user keeps what earlier runs seeded; a fresh name finds this run's row.
function makeUniqueCompany(name: string) {
  return `${name} ${randomUUID().slice(0, 8)}`;
}

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

test.describe("with a stored session", () => {
  test.use({ storageState: AUTH_STATE_FILE });

  // The user is shared with parallel tests, so each removes only what it seeded.
  let seeded: string[] = [];
  const seedApplication: typeof seedFor = async (...args) => {
    const id = await seedFor(...args);
    seeded.push(id);
    return id;
  };

  test.afterEach(async () => {
    await removeApplicationsById(seeded);
    seeded = [];
  });

  test("dashboard has no accessibility violations", async ({ page }) => {
    await seedApplication(page.request, {
      companyName: makeUniqueCompany("Dashboard Corp"),
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      source: "LinkedIn",
      city: "Berlin",
    });
    await page.goto(routes.dashboard);
    await expect(
      page.getByRole("region", { name: messages.dashboard.summary.title }),
    ).toBeVisible();

    await expectNoViolations(page);
  });

  test("applications list has no accessibility violations", async ({ page }) => {
    await seedApplication(page.request, {
      companyName: makeUniqueCompany("Axe Corp"),
      positionTitle: "Engineer",
      status: "interview",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
    });
    await page.goto(routes.applications);
    await expect(page.getByRole("table", { name: messages.applications.title })).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();

    expect(results.violations).toEqual([]);
  });

  test("applications list with rows selected and the action bar showing has no accessibility violations", async ({
    page,
  }) => {
    const companyName = makeUniqueCompany("Selected Corp");
    for (const positionTitle of ["Engineer", "Designer"]) {
      await seedApplication(page.request, {
        companyName,
        positionTitle,
        status: "applied",
        appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      });
    }
    // Only this run's rows: the shared user holds others.
    await page.goto(
      buildApplicationsPath(ApplicationsView.Active, { ...defaultListQuery, search: companyName }),
    );
    await page
      .getByRole("table", { name: t.title })
      .getByRole("checkbox", {
        name: t.selection.row(t.name({ companyName, positionTitle: "Engineer" })),
      })
      .check();
    await expect(page.getByRole("checkbox", { name: t.selection.shown })).toHaveAttribute(
      "aria-checked",
      "mixed",
    );
    await expect(page.getByRole("region", { name: t.selection.count(1) })).toBeVisible();

    await expectNoViolations(page);
  });

  test("applications list with search, filters and order has no accessibility violations", async ({
    page,
  }) => {
    const companyName = makeUniqueCompany("Filter Corp");
    await seedApplication(page.request, {
      companyName,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
    });
    await page.goto(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        search: companyName,
        statuses: ["applied"],
        sort: ApplicationSort.Company,
        direction: SortDirection.Ascending,
      }),
    );
    // The shared user's count of applied applications varies with other tests.
    const appliedChip = new RegExp(`^${t.status.applied} \\d+$`);
    await expect(page.getByRole("button", { name: appliedChip })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("link", { name: t.filters.clear })).toBeVisible();

    await expectNoViolations(page);
  });

  // With the country menu open, so its items are checked too.
  test("applications list with country and date filters applied and open has no accessibility violations", async ({
    page,
  }) => {
    // The shared user holds other runs' countries; this run's alone is filtered on.
    const country = makeUniqueCompany("Axeland");
    await seedApplication(page.request, {
      companyName: makeUniqueCompany("Country Corp"),
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      city: "Berlin",
      country,
    });
    await page.goto(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        countries: [country],
        appliedFrom: "2026-08-01",
        appliedTo: "2026-09-30",
      }),
    );
    await page.getByRole("button", { name: t.filters.countries([country]) }).click();
    await expect(page.getByRole("menuitemcheckbox", { name: `${country} 1` })).toBeChecked();
    await expect(
      page
        .getByRole("group", { name: t.filters.appliedDate.label })
        .getByLabel(t.filters.appliedDate.from),
    ).toHaveValue("2026-08-01");

    await expectNoViolations(page);
  });

  test.describe("in the dark theme", () => {
    test.use({ colorScheme: "dark" });

    test("applications list has no accessibility violations", async ({ page }) => {
      await seedApplication(page.request, {
        companyName: makeUniqueCompany("Dark Corp"),
        positionTitle: "Engineer",
        status: "interview",
        appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      });
      await page.goto(routes.applications);
      await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
      await expect(page.getByRole("table", { name: t.title })).toBeVisible();

      await expectNoViolations(page);
    });

    test("dashboard has no accessibility violations", async ({ page }) => {
      await seedApplication(page.request, {
        companyName: makeUniqueCompany("Dark Dashboard Corp"),
        positionTitle: "Engineer",
        status: "interview",
        appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      });
      await page.goto(routes.dashboard);
      await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
      await expect(
        page.getByRole("region", { name: messages.dashboard.summary.title }),
      ).toBeVisible();

      await expectNoViolations(page);
    });

    test("application page has no accessibility violations", async ({ page }) => {
      const id = await seedApplication(page.request, {
        companyName: makeUniqueCompany("Dark Page Corp"),
        positionTitle: "Engineer",
        status: "screening",
        appliedAt: new Date("2026-08-31T22:00:00.000Z"),
        salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
      });
      await page.goto(buildApplicationPath(id));
      await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
      await expect(page.getByRole("region", { name: t.page.history })).toBeVisible();

      await expectNoViolations(page);
    });
  });

  // Every element the description renders, and a link and an image it drops.
  const jobDescription = [
    "# Senior engineer",
    "We build **payments** and *ledgers*, ~~slowly~~ quickly.\nA second line.",
    "### Stack",
    "- Go\n  - nested\n- Kafka",
    "1. Apply\n2. Interview",
    "- [x] Remote\n- [ ] Relocation",
    "| Area | Tools |\n| --- | --- |\n| Data | PostgreSQL |",
    "> We answer every application.",
    "Use `go test` and:\n\n```\nmake check\n```",
    "---",
    "#### Links",
    "[Careers](https://example.com/careers) ![Team](https://example.com/team.png)",
  ].join("\n\n");

  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`job description in the ${colorScheme} theme`, () => {
      test.use({ colorScheme });

      for (const view of [form.jobDescription.read, form.jobDescription.edit]) {
        test(`open in ${view} has no accessibility violations`, async ({ page }) => {
          const id = await seedApplication(page.request, {
            companyName: makeUniqueCompany("Description Corp"),
            positionTitle: "Engineer",
            status: "applied",
            appliedAt: new Date("2026-08-31T22:00:00.000Z"),
            jobDescription,
          });
          await page.goto(buildApplicationPath(id));
          await page.getByText(form.jobDescription.title, { exact: true }).click();
          await page.getByRole("tab", { name: view }).click();
          await expect(page.getByRole("tab", { name: view })).toHaveAttribute(
            "aria-selected",
            "true",
          );

          await expectNoViolations(page);
        });
      }
    });
  }

  // With the salary section open, so its inputs are checked too.
  test("new application form has no accessibility violations", async ({ page }) => {
    await page.goto(routes.newApplication);
    await page.getByText(form.salary.title).click();
    await expect(
      page.getByRole("textbox", { name: form.salary.amounts.advertised.from }),
    ).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();

    expect(results.violations).toEqual([]);
  });

  test("new application form showing errors has no accessibility violations", async ({ page }) => {
    await page.goto(routes.newApplication);
    await page.getByText(form.salary.title).click();
    await page.getByRole("textbox", { name: form.salary.amounts.advertised.from }).fill("80000");
    await page.getByRole("textbox", { name: form.salary.amounts.advertised.to }).fill("70000");
    await page.getByRole("button", { name: form.submit }).click();
    await expect(page.getByText(form.errors.companyName)).toBeVisible();
    await expect(page.getByText(form.salary.errors.amount)).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();

    expect(results.violations).toEqual([]);
  });

  test("archived applications have no accessibility violations", async ({ page }) => {
    const companyName = makeUniqueCompany("Archived Corp");
    await seedApplication(page.request, {
      companyName,
      positionTitle: "Engineer",
      status: "rejected",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
    });
    await page.goto(routes.applications);
    const name = t.name({ companyName, positionTitle: "Engineer" });
    const archive = page.getByRole("button", { name: t.actions.label(t.actions.archive, name) });
    await archive.click();
    await expect(archive).toBeHidden();
    await page.goto(buildApplicationsPath(ApplicationsView.Archived));
    await expect(
      page.getByRole("button", { name: t.actions.label(t.actions.unarchive, name) }),
    ).toBeVisible();

    await expectNoViolations(page);
  });

  test("status menu has no accessibility violations", async ({ page }) => {
    const companyName = makeUniqueCompany("Menu Corp");
    await seedApplication(page.request, {
      companyName,
      positionTitle: "Engineer",
      status: "interview",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
    });
    await page.goto(routes.applications);
    await page
      .getByRole("button", {
        name: t.statusChange.trigger(
          t.status.interview,
          t.name({ companyName, positionTitle: "Engineer" }),
        ),
      })
      .click();
    await expect(page.getByRole("menu")).toBeVisible();

    await expectNoViolations(page);
  });

  test("delete dialog has no accessibility violations", async ({ page }) => {
    const companyName = makeUniqueCompany("Dialog Corp");
    await seedApplication(page.request, {
      companyName,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
    });
    await page.goto(routes.applications);
    await page
      .getByRole("button", {
        name: t.actions.label(t.actions.delete, t.name({ companyName, positionTitle: "Engineer" })),
      })
      .click();
    await expect(page.getByRole("alertdialog", { name: t.deleteDialog.title })).toBeVisible();

    await expectNoViolations(page);
  });

  test.describe("documents", () => {
    let seededDocuments: string[] = [];

    test.afterEach(async () => {
      await removeDocumentsById(seededDocuments);
      seededDocuments = [];
    });

    // Every type tag, and a version select, which a document shows from its second file on.
    for (const colorScheme of ["light", "dark"] as const) {
      test(`documents table in the ${colorScheme} theme has no accessibility violations`, async ({
        browser,
      }) => {
        const context = await browser.newContext({ storageState: AUTH_STATE_FILE, colorScheme });
        const page = await context.newPage();
        const prefix = makeUniqueCompany("Axe");
        for (const type of documentTypes) {
          seededDocuments.push(
            await seedDocument(page.request, {
              title: `${prefix} ${type}`,
              type,
              versions: type === "cv" ? 2 : 1,
            }),
          );
        }
        await page.goto(buildDocumentsPath({ ...defaultDocumentListQuery, search: prefix }));
        await expect(
          page.getByRole("combobox", { name: messages.documents.versions.select(`${prefix} cv`) }),
        ).toBeVisible();

        await expectNoViolations(page);
        await context.close();
      });
    }

    test("upload dialog showing errors has no accessibility violations", async ({ page }) => {
      await page.goto(routes.documents);
      await page.getByRole("button", { name: messages.documents.upload }).click();
      const dialog = page.getByRole("dialog", { name: messages.documents.uploadDialog.title });
      await dialog.getByRole("button", { name: messages.documents.form.submit }).click();
      await expect(dialog.getByText(messages.documents.form.errors.fileMissing)).toBeVisible();

      await expectNoViolations(page);
    });
  });

  // With the salary and contact sections open, as stored values open them.
  test("application page has no accessibility violations", async ({ page }) => {
    const id = await seedApplication(page.request, {
      companyName: makeUniqueCompany("Page Corp"),
      positionTitle: "Engineer",
      status: "interview",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
      contact: { name: "Jane Doe", email: "jane@example.com" },
    });
    await page.goto(buildApplicationPath(id));
    await expect(page.getByRole("region", { name: t.page.history })).toBeVisible();
    await expect(page.getByRole("textbox", { name: form.contact.labels.email })).toBeVisible();

    await expectNoViolations(page);
  });

  test("application page showing errors has no accessibility violations", async ({ page }) => {
    const application = { companyName: makeUniqueCompany("Error Corp"), positionTitle: "Engineer" };
    const id = await seedApplication(page.request, application);
    await page.goto(buildApplicationPath(id));
    // Typing before hydration would be overwritten by it. Saving stays disabled
    // until something changes, so the status tag is the sign of hydration.
    await expect(
      page.getByRole("button", {
        name: t.statusChange.trigger(t.status.draft, t.name(application)),
      }),
    ).toBeEnabled();
    await page.getByRole("textbox", { name: form.labels.companyName }).fill("");
    await page.getByRole("textbox", { name: form.labels.sourceUrl }).fill("nope");
    await page.getByRole("button", { name: form.saveChanges }).click();
    await expect(page.getByText(form.errors.companyName)).toBeVisible();
    await expect(page.getByText(form.errors.sourceUrl)).toBeVisible();

    await expectNoViolations(page);
  });
});
