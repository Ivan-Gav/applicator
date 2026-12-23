import { expect, type Page, test } from "@playwright/test";
import {
  buildApplicationPath,
  APPLICATIONS_PAGE_SIZE,
  buildApplicationsPath,
  ApplicationsView,
  routes,
} from "@/app/routes";
import { ApplicationSort, defaultListQuery, SortDirection } from "@/domain/application/list";
import { getLikelyNextStatuses, getOtherNextStatuses } from "@/domain/application/rules";
import { knownSources } from "@/domain/source/known-sources";
import type { ApplicationStatus } from "@/domain/application/model";
import { formatDay } from "@/lib/date";
import { messages } from "@/ui/messages";
import { removeApplications, seedApplication, seedApplications } from "./support/applications";
import { APPLICATIONS_STATE_FILE } from "./support/auth";
import { isAt } from "./support/urls";

const t = messages.applications;

// East of UTC: midnight there is still the previous day in UTC, so a date
// shown without the browser's zone would be off by one.
const TIME_ZONE = "Asia/Tokyo";
// Midnight of 1 September in Tokyo.
const firstOfSeptember = new Date("2026-08-31T15:00:00.000Z");
const appliedOn = formatDay(firstOfSeptember, TIME_ZONE);

test.use({ storageState: APPLICATIONS_STATE_FILE, timezoneId: TIME_ZONE });
// One user for the whole file, emptied before each test: one at a time.
test.describe.configure({ mode: "default" });

test.beforeEach(async ({ page }) => {
  await removeApplications(page.request);
});

function getRow(page: Page, company: string) {
  return page.getByRole("row").filter({ hasText: company });
}

function getActionButton(page: Page, action: string, company: string, position: string) {
  return page.getByRole("button", {
    name: t.actions.label(action, t.name({ companyName: company, positionTitle: position })),
  });
}

// The tag of an application in an open status, which is the menu that changes it.
function getStatusTag(page: Page, status: ApplicationStatus, company: string, position: string) {
  return page.getByRole("button", {
    name: t.statusChange.trigger(
      t.status[status],
      t.name({ companyName: company, positionTitle: position }),
    ),
  });
}

test("an application created through the form or from pasted JSON is listed, edited on its page, and survives reloads", async ({
  page,
}) => {
  await page.goto(routes.applications);
  await expect(page.getByRole("heading", { name: t.empty.title })).toBeVisible();

  await page.getByRole("link", { name: t.add }).click();
  await expect(page).toHaveURL(isAt(routes.newApplication));
  await page.getByRole("textbox", { name: t.form.labels.companyName }).fill("Initech");
  await page.getByRole("textbox", { name: t.form.labels.positionTitle }).fill("Platform Engineer");
  await page
    .getByRole("combobox", { name: t.form.labels.status })
    .selectOption({ label: t.status.applied });
  await page.getByLabel(t.form.labels.appliedAt).fill("2026-09-01");
  // Picked from the known sources, listed on a click, nothing typed.
  const source = page.getByRole("combobox", { name: t.form.labels.source });
  await source.click();
  await expect(
    page.getByRole("listbox", { name: t.form.source.matches }).getByRole("option"),
  ).toHaveText(knownSources);
  await page.getByRole("option", { name: "LinkedIn" }).click();
  await expect(source).toHaveValue("LinkedIn");
  await page.getByText(t.form.salary.title).click();
  await page.getByRole("textbox", { name: t.form.salary.amounts.advertised.from }).fill("60000");
  await page.getByRole("textbox", { name: t.form.salary.amounts.advertised.to }).fill("70000");
  await page
    .getByRole("combobox", { name: t.form.salary.period })
    .selectOption({ label: t.salary.period.year });
  await page.getByRole("button", { name: t.form.submit }).click();

  await expect(page).toHaveURL(isAt(routes.applications));
  const row = getRow(page, "Initech");
  await expect(row).toContainText("Platform Engineer");
  await expect(row).toContainText(appliedOn);
  await expect(getStatusTag(page, "applied", "Initech", "Platform Engineer")).toBeVisible();

  // Proves the row came from the database, not from client state.
  await page.reload();
  await expect(row).toContainText("Platform Engineer");
  await expect(getStatusTag(page, "applied", "Initech", "Platform Engineer")).toBeVisible();
  await expect(page.getByRole("heading", { name: t.empty.title })).toBeHidden();

  const name = t.name({ companyName: "Initech", positionTitle: "Platform Engineer" });
  await row.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Initech" })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`^${name}`));
  await expect(
    page.getByRole("textbox", { name: t.form.salary.amounts.advertised.to }),
  ).toHaveValue("70000");
  // Typed in German, picked from the reference list, stored by its canonical name.
  const city = page.getByRole("combobox", { name: t.form.labels.city });
  await city.fill("München");
  await page.getByRole("option", { name: t.form.city.option("Munich", "München") }).click();
  await expect(city).toHaveValue("Munich");
  await expect(page.getByRole("textbox", { name: t.form.labels.country })).toHaveValue("Germany");
  await expect(source).toHaveValue("LinkedIn");
  // A source no suggestion knows, stored as typed.
  await source.fill("Berliner Tech-Stammtisch");
  await page.getByRole("button", { name: t.form.saveChanges }).click();
  await expect(page.getByText(t.form.saved)).toBeVisible();

  await page.reload();
  await expect(city).toHaveValue("Munich");
  await expect(source).toHaveValue("Berliner Tech-Stammtisch");
  await expect(page.getByRole("textbox", { name: t.form.labels.country })).toHaveValue("Germany");
  await expect(
    page.getByRole("textbox", { name: t.form.salary.amounts.advertised.from }),
  ).toHaveValue("60000");

  // A source once used is suggested from then on.
  await source.fill("stammtisch");
  await expect(page.getByRole("option", { name: "Berliner Tech-Stammtisch" })).toBeVisible();

  // Filled in from pasted JSON, then saved through the same form.
  await page.goto(routes.newApplication);
  await page.getByText(t.form.paste.title).click();
  await page.getByRole("textbox", { name: t.form.paste.label }).fill(
    JSON.stringify({
      companyName: "Globex",
      positionTitle: "Backend Developer",
      status: "Interview",
      appliedAt: "2026-09-01",
      city: "Hamburg",
      workMode: "remote",
      salary: { advertised: { min: 55000, max: 65000 } },
    }),
  );
  await page.getByRole("button", { name: t.form.paste.apply }).click();
  await expect(page.getByRole("status")).toHaveText(t.form.paste.filled);
  await expect(page.getByRole("textbox", { name: t.form.labels.companyName })).toHaveValue(
    "Globex",
  );
  await expect(page.getByRole("combobox", { name: t.form.labels.status })).toHaveValue("interview");
  await expect(page.getByLabel(t.form.labels.appliedAt)).toHaveValue("2026-09-01");
  await expect(page.getByRole("combobox", { name: t.form.labels.city })).toHaveValue("Hamburg");
  await expect(
    page.getByRole("textbox", { name: t.form.salary.amounts.advertised.to }),
  ).toHaveValue("65000");
  await page.getByRole("button", { name: t.form.submit }).click();

  await expect(page).toHaveURL(isAt(routes.applications));
  await page.reload();
  const pastedRow = getRow(page, "Globex");
  await expect(pastedRow).toContainText("Backend Developer");
  await expect(pastedRow).toContainText("Hamburg");
  await expect(pastedRow).toContainText(appliedOn);
  await expect(getStatusTag(page, "interview", "Globex", "Backend Developer")).toBeVisible();
});

test("a status changed from the list is dated by the server and lands in the history", async ({
  page,
}) => {
  const id = await seedApplication(
    page.request,
    {
      companyName: "Hooli",
      positionTitle: "SRE",
      status: "applied",
      appliedAt: firstOfSeptember,
    },
    firstOfSeptember,
  );
  await page.goto(routes.applications);

  await getStatusTag(page, "applied", "Hooli", "SRE").click();
  const menu = page.getByRole("menu");
  // The likely moves first, then every other status.
  await expect(menu.getByRole("menuitem")).toHaveText(
    [...getLikelyNextStatuses("applied"), ...getOtherNextStatuses("applied")].map(
      (to) => t.status[to],
    ),
  );
  await menu.getByRole("menuitem", { name: t.status.screening }).click();
  await expect(getStatusTag(page, "screening", "Hooli", "SRE")).toBeVisible();

  await page.reload();
  await expect(getStatusTag(page, "screening", "Hooli", "SRE")).toBeVisible();

  await page.goto(buildApplicationPath(id));
  const screenedOn = formatDay(new Date(), TIME_ZONE);
  const history = page.getByRole("region", { name: t.page.history });
  await expect(history.getByRole("listitem")).toHaveText([
    `${t.status.applied}${appliedOn}`,
    `${t.status.screening}${screenedOn}`,
  ]);
  await expect(page.getByRole("definition").filter({ hasText: screenedOn })).toBeVisible();
});

test("archiving hides an application until it is restored, and deleting removes it", async ({
  page,
}) => {
  await seedApplication(page.request, { companyName: "Umbrella", positionTitle: "Engineer" });
  await seedApplication(page.request, { companyName: "Vandelay", positionTitle: "Importer" });
  await page.goto(routes.applications);

  await getActionButton(page, t.actions.archive, "Umbrella", "Engineer").click();
  await expect(getRow(page, "Umbrella")).toBeHidden();

  await page.goto(buildApplicationsPath(ApplicationsView.Archived));
  await expect(getRow(page, "Umbrella")).toBeVisible();
  await expect(getRow(page, "Vandelay")).toBeHidden();
  await getActionButton(page, t.actions.unarchive, "Umbrella", "Engineer").click();
  await expect(page.getByRole("heading", { name: t.emptyArchived.title })).toBeVisible();

  await page.goto(routes.applications);
  await expect(getRow(page, "Umbrella")).toBeVisible();

  await getActionButton(page, t.actions.delete, "Vandelay", "Importer").click();
  const confirm = page.getByRole("alertdialog", { name: t.deleteDialog.title });
  await expect(confirm).toContainText(
    t.deleteDialog.description(t.name({ companyName: "Vandelay", positionTitle: "Importer" })),
  );
  await confirm.getByRole("button", { name: t.deleteDialog.confirm }).click();
  // The open dialog hides the rows from roles; it closes once the deletion is done.
  await expect(confirm).toBeHidden();
  await expect(getRow(page, "Vandelay")).toBeHidden();

  await page.reload();
  await expect(getRow(page, "Umbrella")).toBeVisible();
  await expect(getRow(page, "Vandelay")).toBeHidden();
  await page.goto(buildApplicationsPath(ApplicationsView.Archived));
  await expect(getRow(page, "Vandelay")).toBeHidden();
});

test("a click outside the status menu or the delete dialog only closes it", async ({ page }) => {
  await seedApplication(page.request, {
    companyName: "Soylent",
    positionTitle: "Chef",
    status: "applied",
    appliedAt: firstOfSeptember,
  });
  await page.goto(routes.applications);
  const rowLink = getRow(page, "Soylent").getByRole("link");
  // Taken while nothing covers the row: an open dialog hides it from role queries.
  const box = await rowLink.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box!;
  // A click where the row's own link lies: whatever covers it must take the click.
  const clickOnRowLink = () => page.mouse.click(x + width / 2, y + height / 2);

  await getStatusTag(page, "applied", "Soylent", "Chef").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await clickOnRowLink();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page).toHaveURL(isAt(routes.applications));

  await getActionButton(page, t.actions.delete, "Soylent", "Chef").click();
  const confirm = page.getByRole("alertdialog", { name: t.deleteDialog.title });
  await expect(confirm).toBeVisible();
  await clickOnRowLink();
  await expect(confirm).toBeHidden();
  await expect(page).toHaveURL(isAt(routes.applications));
  await expect(rowLink).toBeVisible();
});

const selection = t.selection;

function getRowCheckbox(page: Page, company: string, position = "Engineer") {
  return page.getByRole("table", { name: t.title }).getByRole("checkbox", {
    name: selection.row(t.name({ companyName: company, positionTitle: position })),
  });
}

function getHeaderCheckbox(page: Page) {
  return page.getByRole("checkbox", { name: selection.shown });
}

// The action bar, named by how many are selected; absent while none are.
function getSelectionBar(page: Page, count?: number) {
  return count === undefined
    ? page.getByRole("region", { name: /selected$/ })
    : page.getByRole("region", { name: selection.count(count) });
}

test("rows are ticked one by one or a page at a time, every match on request, and the selection outlives more rows and a new order but not a search", async ({
  page,
}) => {
  const day = 24 * 60 * 60 * 1000;
  // One more than a page: "Company 50" is the newest, "Company 00" is not loaded at first.
  await seedApplications(
    page.request,
    Array.from({ length: APPLICATIONS_PAGE_SIZE + 1 }, (_, index) => ({
      companyName: `Company ${String(index).padStart(2, "0")}`,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date(firstOfSeptember.getTime() + index * day),
    })),
  );
  const matchingCount = APPLICATIONS_PAGE_SIZE + 1;
  const selectAllMatching = page.getByRole("button", {
    name: selection.selectAllMatching(matchingCount),
  });
  await page.goto(routes.applications);
  await expect(getSelectionBar(page)).toBeHidden();

  await getRowCheckbox(page, "Company 50").check();
  await getRowCheckbox(page, "Company 49").check();
  await expect(getSelectionBar(page, 2)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: selection.count(2) })).toBeAttached();
  await expect(getHeaderCheckbox(page)).toHaveAttribute("aria-checked", "mixed");
  await expect(selectAllMatching).toBeHidden();

  // The header ticks the rows loaded only; every match is a separate step.
  await getHeaderCheckbox(page).click();
  await expect(getHeaderCheckbox(page)).toBeChecked();
  await expect(getSelectionBar(page, APPLICATIONS_PAGE_SIZE)).toBeVisible();
  await expect(selectAllMatching).toBeVisible();

  await page.getByRole("link", { name: t.showMore }).click();
  await expect(page.getByRole("table", { name: t.title }).getByRole("row")).toHaveCount(
    matchingCount + 1,
  );
  await expect(getSelectionBar(page, APPLICATIONS_PAGE_SIZE)).toBeVisible();
  await expect(getRowCheckbox(page, "Company 00")).not.toBeChecked();
  await expect(getHeaderCheckbox(page)).toHaveAttribute("aria-checked", "mixed");

  await page.getByRole("link", { name: t.columns.company }).click();
  await expect(page.getByRole("columnheader", { name: t.columns.company })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  // A new order starts at its first page again: "Company 50" is ticked but no longer loaded.
  await expect(getSelectionBar(page, APPLICATIONS_PAGE_SIZE)).toBeVisible();
  await expect(getRowCheckbox(page, "Company 49")).toBeChecked();
  await expect(getRowCheckbox(page, "Company 00")).not.toBeChecked();

  // Every match, the rows not loaded included.
  await page.goto(routes.applications);
  await getHeaderCheckbox(page).click();
  await selectAllMatching.click();
  await expect(getSelectionBar(page, matchingCount)).toBeVisible();
  await expect(selectAllMatching).toBeHidden();

  // A search, then a filter, each starts the selection over.
  await page.getByRole("searchbox", { name: t.search.label }).fill("company 0");
  await expect(page.getByRole("table", { name: t.title }).getByRole("row")).toHaveCount(11);
  await expect(getSelectionBar(page)).toBeHidden();
  await getRowCheckbox(page, "Company 05").check();
  await expect(getSelectionBar(page, 1)).toBeVisible();
  await page.getByRole("button", { name: `${t.status.applied} ${matchingCount}` }).click();
  await expect(
    page.getByRole("button", { name: `${t.status.applied} ${matchingCount}` }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(getSelectionBar(page)).toBeHidden();
  await expect(getRowCheckbox(page, "Company 05")).not.toBeChecked();
});

test("the selected applications move to one status together, each change journalled", async ({
  page,
}) => {
  const hooliId = await seedApplication(
    page.request,
    {
      companyName: "Hooli",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: firstOfSeptember,
    },
    firstOfSeptember,
  );
  await seedApplication(page.request, {
    companyName: "Initech",
    positionTitle: "Engineer",
    status: "applied",
    appliedAt: firstOfSeptember,
  });
  await seedApplication(page.request, {
    companyName: "Untouched",
    positionTitle: "Engineer",
    status: "applied",
    appliedAt: firstOfSeptember,
  });
  await page.goto(routes.applications);

  await getRowCheckbox(page, "Hooli").check();
  await getRowCheckbox(page, "Initech").check();
  await getSelectionBar(page, 2).getByRole("button", { name: selection.changeStatus }).click();
  const menu = page.getByRole("menu");
  // The row's own menu, in the row's order.
  await expect(menu.getByRole("menuitem")).toHaveText(
    [...getLikelyNextStatuses("applied"), ...getOtherNextStatuses("applied")].map(
      (to) => t.status[to],
    ),
  );
  await menu.getByRole("menuitem", { name: t.status.screening }).click();

  await expect(getStatusTag(page, "screening", "Hooli", "Engineer")).toBeVisible();
  await expect(getStatusTag(page, "screening", "Initech", "Engineer")).toBeVisible();
  await expect(getStatusTag(page, "applied", "Untouched", "Engineer")).toBeVisible();
  await expect(getSelectionBar(page)).toBeHidden();

  await page.reload();
  await expect(getStatusTag(page, "screening", "Initech", "Engineer")).toBeVisible();
  await page.goto(buildApplicationPath(hooliId));
  await expect(page.getByRole("region", { name: t.page.history }).getByRole("listitem")).toHaveText(
    [`${t.status.applied}${appliedOn}`, `${t.status.screening}${formatDay(new Date(), TIME_ZONE)}`],
  );
});

test("the selection is archived, restored from the archived list, and deleted once confirmed", async ({
  page,
}) => {
  await seedApplications(
    page.request,
    ["Umbrella", "Vandelay", "Wonka"].map((companyName) => ({
      companyName,
      positionTitle: "Engineer",
    })),
  );
  await page.goto(routes.applications);

  await getRowCheckbox(page, "Umbrella").check();
  await getRowCheckbox(page, "Vandelay").check();
  await getSelectionBar(page, 2).getByRole("button", { name: selection.archive }).click();
  await expect(getRow(page, "Umbrella")).toBeHidden();
  await expect(getRow(page, "Vandelay")).toBeHidden();
  await expect(getSelectionBar(page)).toBeHidden();

  await page.goto(buildApplicationsPath(ApplicationsView.Archived));
  await getHeaderCheckbox(page).click();
  const archivedBar = getSelectionBar(page, 2);
  await expect(archivedBar.getByRole("button", { name: selection.archive })).toBeHidden();
  await archivedBar.getByRole("button", { name: selection.unarchive }).click();
  await expect(page.getByRole("heading", { name: t.emptyArchived.title })).toBeVisible();

  await page.goto(routes.applications);
  await getRowCheckbox(page, "Umbrella").check();
  await getRowCheckbox(page, "Wonka").check();
  await getSelectionBar(page, 2).getByRole("button", { name: selection.delete }).click();
  const confirm = page.getByRole("alertdialog", { name: selection.deleteDialog.title(2) });
  await expect(confirm).toContainText(selection.deleteDialog.description(2));
  await confirm.getByRole("button", { name: selection.deleteDialog.confirm }).click();
  await expect(confirm).toBeHidden();
  await expect(getRow(page, "Umbrella")).toBeHidden();
  await expect(getRow(page, "Wonka")).toBeHidden();

  await page.reload();
  await expect(getRow(page, "Vandelay")).toBeVisible();
  await expect(getRow(page, "Umbrella")).toBeHidden();
  await expect(getRow(page, "Wonka")).toBeHidden();
});

test("only the company and position link to the application; the other cells are text to select", async ({
  page,
}) => {
  await seedApplication(page.request, {
    companyName: "Soylent",
    positionTitle: "Chef",
    city: "Berlin",
    status: "applied",
    appliedAt: firstOfSeptember,
  });
  await page.goto(routes.applications);
  const city = getRow(page, "Soylent").getByRole("cell", { name: "Berlin" });

  // A triple click selects the cell's text and leaves the list.
  await city.click({ clickCount: 3 });
  await expect(page).toHaveURL(isAt(routes.applications));
  expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBe("Berlin");

  await getRow(page, "Soylent")
    .getByRole("link", { name: t.name({ companyName: "Soylent", positionTitle: "Chef" }) })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Soylent" })).toBeVisible();
});

test("the list shows a page at a time, and the server applies what the URL asks for", async ({
  page,
}) => {
  const day = 24 * 60 * 60 * 1000;
  // One more than a page, applied a day apart: "Company 50" is the newest.
  await seedApplications(
    page.request,
    Array.from({ length: APPLICATIONS_PAGE_SIZE + 1 }, (_, index) => ({
      companyName: `Company ${String(index).padStart(2, "0")}`,
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date(firstOfSeptember.getTime() + index * day),
    })),
  );
  const rows = page.getByRole("table", { name: t.title }).getByRole("row");
  const showMore = page.getByRole("link", { name: t.showMore });

  await page.goto(routes.applications);
  await expect(rows).toHaveCount(APPLICATIONS_PAGE_SIZE + 1);
  await expect(rows.nth(1)).toContainText("Company 50");

  await showMore.click();
  await expect(page).toHaveURL(
    isAt(
      buildApplicationsPath(ApplicationsView.Active, defaultListQuery, 2 * APPLICATIONS_PAGE_SIZE),
    ),
  );
  await expect(rows).toHaveCount(APPLICATIONS_PAGE_SIZE + 2);
  await expect(rows.last()).toContainText("Company 00");
  await expect(showMore).toBeHidden();

  await page.goto(
    buildApplicationsPath(ApplicationsView.Active, { ...defaultListQuery, search: "company 07" }),
  );
  await page.reload();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("Company 07");

  await page.goto(
    buildApplicationsPath(ApplicationsView.Active, { ...defaultListQuery, search: "nowhere" }),
  );
  await expect(page.getByRole("heading", { name: t.nothingMatches.title })).toBeVisible();
});

test("search, filters and order live in the URL and survive a reload", async ({ page }) => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  await seedApplications(page.request, [
    {
      companyName: "Initech",
      positionTitle: "SRE",
      status: "applied",
      appliedAt: new Date(now - 5 * day),
      city: "Berlin",
    },
    {
      companyName: "Globex",
      positionTitle: "Engineer",
      status: "interview",
      appliedAt: new Date(now - 9 * day),
      city: "Munich",
    },
    {
      companyName: "Acme",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date(now - 60 * day),
    },
    {
      companyName: "Hooli",
      positionTitle: "Engineer",
      status: "rejected",
      appliedAt: new Date(now - 30 * day),
      city: "Vienna",
    },
  ]);
  // Each row's one link reads company, then position.
  const readCompanies = () =>
    page.getByRole("table", { name: t.title }).getByRole("cell").getByRole("link");
  const toStartPatterns = (names: string[]) => names.map((name) => new RegExp(`^${name}`));
  await page.goto(routes.applications);

  // Searching as one types, then clearing it.
  await page.getByRole("searchbox", { name: t.search.label }).fill("glo");
  await expect(page).toHaveURL(
    isAt(buildApplicationsPath(ApplicationsView.Active, { ...defaultListQuery, search: "glo" })),
  );
  await expect(readCompanies()).toHaveText(toStartPatterns(["Globex"]));
  await page.getByRole("link", { name: t.filters.clear }).click();
  await expect(page.getByRole("searchbox", { name: t.search.label })).toHaveValue("");
  await expect(readCompanies()).toHaveCount(4);

  // A status filter and an order, both kept in the URL.
  const applied = page.getByRole("button", { name: `${t.status.applied} 2` });
  await applied.click();
  await expect(applied).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: t.columns.company }).click();
  const filteredAndOrdered = buildApplicationsPath(ApplicationsView.Active, {
    ...defaultListQuery,
    statuses: ["applied"],
    sort: ApplicationSort.Company,
    direction: SortDirection.Ascending,
  });
  await expect(page).toHaveURL(isAt(filteredAndOrdered));
  await expect(readCompanies()).toHaveText(toStartPatterns(["Acme", "Initech"]));

  await page.reload();
  await expect(applied).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("columnheader", { name: t.columns.company })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await expect(readCompanies()).toHaveText(toStartPatterns(["Acme", "Initech"]));
  await expect(page.getByText(t.countFiltered(2, 4))).toBeVisible();

  // Clearing the filters keeps the order.
  await page.getByRole("link", { name: t.filters.clear }).click();
  await expect(readCompanies()).toHaveText(toStartPatterns(["Acme", "Globex", "Hooli", "Initech"]));

  // Several cities at once, each a parameter of its own.
  await page.getByRole("button", { name: t.filters.cities([]) }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Berlin/ }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Vienna/ }).click();
  await page.keyboard.press("Escape");
  const twoCities = buildApplicationsPath(ApplicationsView.Active, {
    ...defaultListQuery,
    cities: ["Berlin", "Vienna"],
    sort: ApplicationSort.Company,
    direction: SortDirection.Ascending,
  });
  await expect(page).toHaveURL(isAt(twoCities));
  await expect(readCompanies()).toHaveText(toStartPatterns(["Hooli", "Initech"]));

  await page.reload();
  await expect(
    page.getByRole("button", { name: t.filters.cities(["Berlin", "Vienna"]) }),
  ).toBeVisible();
  await expect(readCompanies()).toHaveText(toStartPatterns(["Hooli", "Initech"]));
});

// Each at 03:00 UTC, the same day in UTC and in Tokyo.
function buildFilterSeeds() {
  return [
    {
      companyName: "Initech",
      positionTitle: "SRE",
      status: "applied",
      appliedAt: new Date("2026-09-05T03:00:00.000Z"),
      city: "Berlin",
      country: "Germany",
    },
    {
      companyName: "Globex",
      positionTitle: "Engineer",
      status: "interview",
      appliedAt: new Date("2026-09-20T03:00:00.000Z"),
      city: "Munich",
      country: "Germany",
    },
    {
      companyName: "Hooli",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-10-10T03:00:00.000Z"),
      city: "Vienna",
      country: "Austria",
    },
    {
      companyName: "Acme",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date("2026-08-15T03:00:00.000Z"),
      city: "Berlin",
      country: "Germany",
    },
    {
      companyName: "Draftly",
      positionTitle: "Engineer",
      status: "draft",
      city: "Zurich",
      country: "Switzerland",
    },
  ] as const;
}

// Each row's one link reads company, then position.
function readListedCompanies(page: Page) {
  return page.getByRole("table", { name: t.title }).getByRole("cell").getByRole("link");
}

function toStartPatterns(names: readonly string[]) {
  return names.map((name) => new RegExp(`^${name}`));
}

function getDayField(page: Page, label: string) {
  return page
    .getByRole("group", { name: t.filters.appliedDate.label })
    .getByLabel(label, { exact: true });
}

test("country and date applied filter the list, alone and with a status and a city, in the URL", async ({
  page,
}) => {
  await seedApplications(page.request, buildFilterSeeds());
  const { appliedDate } = t.filters;
  await page.goto(routes.applications);
  await expect(readListedCompanies(page)).toHaveCount(5);

  // A country, counted over the whole view.
  await page.getByRole("button", { name: t.filters.countries([]) }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Austria 1" })).toBeVisible();
  await page.getByRole("menuitemcheckbox", { name: "Germany 3" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(
    isAt(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        countries: ["Germany"],
      }),
    ),
  );
  await expect(readListedCompanies(page)).toHaveText(
    toStartPatterns(["Globex", "Initech", "Acme"]),
  );
  await expect(page.getByText(t.countFiltered(3, 5))).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: t.filters.countries(["Germany"]) })).toBeVisible();
  await expect(readListedCompanies(page)).toHaveText(
    toStartPatterns(["Globex", "Initech", "Acme"]),
  );
  await page.getByRole("link", { name: t.filters.clear }).click();
  await expect(readListedCompanies(page)).toHaveCount(5);

  // Only "from": everything since that day; the draft has no date applied.
  await getDayField(page, appliedDate.from).fill("2026-09-01");
  await expect(page).toHaveURL(
    isAt(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        appliedFrom: "2026-09-01",
      }),
    ),
  );
  await expect(readListedCompanies(page)).toHaveText(
    toStartPatterns(["Hooli", "Globex", "Initech"]),
  );
  await expect(page.getByText(t.countFiltered(3, 5))).toBeVisible();

  // Only "to": everything up to that day, the day itself included.
  await getDayField(page, appliedDate.from).fill("");
  await getDayField(page, appliedDate.to).fill("2026-09-20");
  await expect(page).toHaveURL(
    isAt(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        appliedTo: "2026-09-20",
      }),
    ),
  );
  await expect(readListedCompanies(page)).toHaveText(
    toStartPatterns(["Globex", "Initech", "Acme"]),
  );
  await page.reload();
  await expect(getDayField(page, appliedDate.from)).toHaveValue("");
  await expect(getDayField(page, appliedDate.to)).toHaveValue("2026-09-20");
  await expect(readListedCompanies(page)).toHaveText(
    toStartPatterns(["Globex", "Initech", "Acme"]),
  );

  // Both ends, then a status, a city and a country on top.
  await getDayField(page, appliedDate.from).fill("2026-09-01");
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Globex", "Initech"]));
  await page.getByRole("button", { name: `${t.status.applied} 3` }).click();
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Initech"]));
  await page.getByRole("button", { name: t.filters.cities([]) }).click();
  await page.getByRole("menuitemcheckbox", { name: "Berlin 2" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: t.filters.countries([]) }).click();
  await page.getByRole("menuitemcheckbox", { name: "Germany 3" }).click();
  await page.keyboard.press("Escape");
  const combined = buildApplicationsPath(ApplicationsView.Active, {
    ...defaultListQuery,
    cities: ["Berlin"],
    countries: ["Germany"],
    statuses: ["applied"],
    appliedFrom: "2026-09-01",
    appliedTo: "2026-09-20",
  });
  await expect(page).toHaveURL(isAt(combined));
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Initech"]));
  await expect(page.getByText(t.countFiltered(1, 5))).toBeVisible();

  await page.reload();
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Initech"]));
  await expect(getDayField(page, appliedDate.from)).toHaveValue("2026-09-01");

  // All time drops both dates and keeps the other filters.
  const allTime = page.getByRole("button", { name: appliedDate.allTime });
  await expect(allTime).toHaveAttribute("aria-pressed", "false");
  await allTime.click();
  await expect(page).toHaveURL(
    isAt(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        cities: ["Berlin"],
        countries: ["Germany"],
        statuses: ["applied"],
      }),
    ),
  );
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Initech", "Acme"]));
  await expect(allTime).toHaveAttribute("aria-pressed", "true");
  await expect(getDayField(page, appliedDate.from)).toHaveValue("");
  await expect(getDayField(page, appliedDate.to)).toHaveValue("");
  await getDayField(page, appliedDate.from).fill("2026-09-01");
  await expect(readListedCompanies(page)).toHaveText(toStartPatterns(["Initech"]));

  // Clearing empties the date fields too.
  await page.getByRole("link", { name: t.filters.clear }).click();
  await expect(page).toHaveURL(isAt(routes.applications));
  await expect(readListedCompanies(page)).toHaveCount(5);
  await expect(getDayField(page, appliedDate.from)).toHaveValue("");
  await expect(getDayField(page, appliedDate.to)).toHaveValue("");
});

test.describe("on a narrow screen", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("a card is ticked from a 44px target, and the bar's actions fit the screen", async ({
    page,
  }) => {
    await seedApplications(page.request, buildFilterSeeds());
    await page.goto(routes.applications);
    const card = page.getByRole("list", { name: t.title }).getByRole("listitem").first();
    const checkbox = card.getByRole("checkbox");
    const box = await checkbox.boundingBox();
    expect(box).not.toBeNull();
    const { x, y, width, height } = box!;
    // A raw mouse click does not wait for the checkbox to work.
    await expect(checkbox).toBeEnabled();

    // 21px from the centre on either side is still the checkbox.
    await page.mouse.click(x + width / 2 + 21, y + height / 2);
    await expect(checkbox).toBeChecked();
    await page.mouse.click(x + width / 2, y + height / 2 - 21);
    await expect(checkbox).not.toBeChecked();
    await checkbox.check();

    const bar = getSelectionBar(page, 1);
    for (const action of [selection.changeStatus, selection.archive, selection.delete]) {
      const button = bar.getByRole("button", { name: action });
      await expect(button).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("the date fields sit on a row of their own and filter the cards", async ({ page }) => {
    await seedApplications(page.request, buildFilterSeeds());
    await page.goto(routes.applications);
    const cards = page.getByRole("list", { name: t.title }).getByRole("listitem");
    await expect(cards).toHaveCount(5);

    const from = getDayField(page, t.filters.appliedDate.from);
    const to = getDayField(page, t.filters.appliedDate.to);
    const fromBox = await from.boundingBox();
    const toBox = await to.boundingBox();
    expect(fromBox?.y).toBe(toBox?.y);
    expect((toBox?.x ?? 0) + (toBox?.width ?? 0)).toBeLessThanOrEqual(390);

    await to.fill("2026-09-05");
    await expect(page).toHaveURL(
      isAt(
        buildApplicationsPath(ApplicationsView.Active, {
          ...defaultListQuery,
          appliedTo: "2026-09-05",
        }),
      ),
    );
    await expect(cards).toHaveCount(2);
  });
});
