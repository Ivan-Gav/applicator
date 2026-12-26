import { render, screen, waitFor, waitForElementToBeRemoved, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/domain/application/model";
import { formatDay, formatShortDay } from "@/lib/date";
import { applicationStatuses } from "@/domain/application/model";
import { getLikelyNextStatuses, getOtherNextStatuses } from "@/domain/application/rules";
import { MAX_BULK_APPLICATIONS } from "@/domain/application/schema";
import { buildApplication } from "@/test/application.fixture";
import { messages } from "@/ui/messages";
import { ApplicationSort, LONG_WAIT_DAYS, SortDirection } from "@/domain/application/list";
import type { SortLink } from "@/ui/SortableHead";
import type { SortOption } from "@/ui/SortSelect";
import { type ApplicationListControls, ApplicationList } from "./ApplicationList";
import type { SelectableApplication } from "./row-selection";
import type { ApplicationBulkActions } from "./SelectionBar";

// The search, the filter chips and the sort select navigate through the router.
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush, replace: vi.fn() }) }));

afterEach(() => {
  vi.clearAllMocks();
});

const t = messages.applications;
// Midnight in Berlin on 1 September; still 31 August in UTC.
const appliedAt = new Date("2026-08-31T22:00:00.000Z");
const TIME_ZONE = "Europe/Berlin";
const now = new Date("2026-09-15T10:00:00.000Z");

const actions = {
  changeStatus: vi.fn(),
  archive: vi.fn(),
  unarchive: vi.fn(),
  delete: vi.fn(),
};

type ListOptions = {
  isArchived?: boolean;
  isFilteredToNothing?: boolean;
  showMoreHref?: string | null;
  controls?: ApplicationListControls | null;
  /** Every matching application; the shown ones unless given. */
  allMatching?: readonly SelectableApplication[];
  selectionScope?: string;
  bulkActions?: ApplicationBulkActions;
};

function buildBulkActions(): ApplicationBulkActions {
  const succeedAll = (ids: string[]) => Promise.resolve({ succeededIds: ids });
  return {
    changeStatus: vi.fn(succeedAll),
    archive: vi.fn(succeedAll),
    unarchive: vi.fn(succeedAll),
    delete: vi.fn(succeedAll),
  };
}

// Ordered by the applied day, newest first, as by default.
const sorting = Object.fromEntries(
  Object.values(ApplicationSort).map((sort) => [
    sort,
    {
      href: `/list?sort=${sort}`,
      direction: sort === ApplicationSort.AppliedAt ? SortDirection.Descending : null,
    },
  ]),
) as Record<ApplicationSort, SortLink>;

const sortOptions: SortOption<ApplicationSort>[] = [
  {
    sort: ApplicationSort.AppliedAt,
    direction: SortDirection.Descending,
    href: "/list",
    isSelected: true,
  },
  {
    sort: ApplicationSort.Company,
    direction: SortDirection.Ascending,
    href: "/list?sort=company&dir=asc",
    isSelected: false,
  },
];

const controls: ApplicationListControls = {
  search: { action: "/list", name: "q", value: "", hiddenFields: [], shownParam: "shown" },
  filters: {
    statuses: [],
    waitingLong: null,
    cities: null,
    countries: null,
    appliedDate: {
      from: null,
      to: null,
      baseHref: "/list",
      fromParam: "from",
      toParam: "to",
      shownParam: "shown",
      today: "2026-12-22",
    },
    clearHref: null,
  },
  total: 28,
  matching: 15,
  isFiltered: true,
};

function buildListElement(
  applications: Application[],
  {
    isArchived = false,
    isFilteredToNothing = false,
    showMoreHref = null,
    controls = null,
    allMatching = applications,
    selectionScope = "/list",
    bulkActions = buildBulkActions(),
  }: ListOptions = {},
) {
  return (
    <ApplicationList
      applications={applications}
      isArchived={isArchived}
      isFilteredToNothing={isFilteredToNothing}
      showMoreHref={showMoreHref}
      allMatching={allMatching.map(({ id, status }) => ({ id, status }))}
      selectionScope={selectionScope}
      controls={controls}
      sorting={sorting}
      sortOptions={sortOptions}
      addHref="/new"
      activeHref="/list"
      archivedHref="/list?view=archived"
      applicationHref={(id) => `/list/${id}`}
      timeZone={TIME_ZONE}
      now={now}
      actions={actions}
      bulkActions={bulkActions}
    />
  );
}

function renderList(applications: Application[], options: ListOptions = {}) {
  return render(buildListElement(applications, options));
}

function getRows(table: HTMLElement) {
  const [, ...rows] = within(table).getAllByRole("row");
  return rows;
}

// The table shows from medium up and the cards on narrow; jsdom applies no CSS, so both are there.
function getTable(name: string = t.title) {
  return screen.getByRole("table", { name });
}

function getCards(name: string = t.title) {
  return within(screen.getByRole("list", { name })).getAllByRole("listitem");
}

const getDaysBeforeNow = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("ApplicationList", () => {
  it("tells a user without applications how to add one", () => {
    renderList([]);

    expect(screen.getByRole("heading", { name: t.empty.title })).toBeVisible();
    expect(screen.getByText(t.empty.description)).toBeVisible();
    expect(screen.getByRole("link", { name: t.add })).toHaveAttribute("href", "/new");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("shows date, company and position, city and work mode, status and waiting, and nothing else", () => {
    renderList([
      buildApplication({
        id: "00000000-0000-4000-8000-0000000000a2",
        companyName: "Globex",
        positionTitle: "Platform Engineer",
        city: "Berlin",
        workMode: "hybrid",
        status: "interview",
        appliedAt,
        lastContactAt: new Date("2026-09-01T10:00:00.000Z"),
        notes: "Not for the row",
        salary: {
          advertised: { min: 60_000, max: 70_000 },
          estimated: { min: null, max: null },
          asked: { min: null, max: null },
          currency: "EUR",
          period: "year",
        },
      }),
      buildApplication({ companyName: "Acme", positionTitle: "Backend Engineer", appliedAt: null }),
    ]);

    const table = getTable();
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "",
      `${t.columns.appliedAt}${messages.list.sortIndicator.desc}`,
      t.columns.company,
      t.columns.city,
      t.columns.status,
      t.columns.waiting,
      t.columns.actions,
    ]);

    const [newest, oldest] = getRows(table);
    if (!newest || !oldest) {
      throw new Error("expected two application rows");
    }
    const cells = within(newest).getAllByRole("cell");
    // The position alone on wide; on medium, where the City column is not shown, with the city.
    expect(cells.slice(1, 4).map((cell) => cell.textContent)).toEqual([
      formatDay(appliedAt, TIME_ZONE),
      `GlobexPlatform Engineer${t.positionAndCity("Platform Engineer", "Berlin")}`,
      `Berlin${t.workMode.hybrid}`,
    ]);
    expect(within(newest).getByText(formatDay(appliedAt, TIME_ZONE))).toHaveAttribute(
      "datetime",
      "2026-09-01",
    );
    expect(
      within(newest).getByRole("button", {
        name: t.statusChange.trigger(
          t.status.interview,
          t.name({ companyName: "Globex", positionTitle: "Platform Engineer" }),
        ),
      }),
    ).toBeVisible();
    expect(cells[5]).toHaveTextContent(t.waiting.daysSpoken(14));
    expect(newest).not.toHaveTextContent("Not for the row");
    expect(newest).not.toHaveTextContent("60,000");
    expect(within(oldest).getAllByRole("cell")[1]).toHaveTextContent(t.notApplied);
  });

  it("counts waiting days in one format, and none for a closed application", () => {
    renderList([
      buildApplication({
        id: "00000000-0000-4000-8000-0000000000a3",
        companyName: "Initech",
        appliedAt: new Date("2026-07-01T10:00:00.000Z"),
      }),
      buildApplication({ companyName: "Hooli", status: "rejected" }),
    ]);

    const [waiting, closed] = getRows(getTable());
    expect(within(waiting!).getAllByRole("cell")[5]).toHaveTextContent(t.waiting.days(76));
    expect(within(closed!).getAllByRole("cell")[5]).toHaveTextContent(t.waiting.none);
    expect(within(closed!).getAllByRole("cell")[5]).toHaveTextContent(t.waiting.noneSpoken);
  });

  it("opens an application from its row, through one link named after it", () => {
    renderList([buildApplication({ id: "00000000-0000-4000-8000-0000000000a7" })]);
    const name = t.name({ companyName: "Acme", positionTitle: "Engineer" });

    for (const container of [getTable(), ...getCards()]) {
      expect(within(container).getByRole("link", { name })).toHaveAttribute(
        "href",
        "/list/00000000-0000-4000-8000-0000000000a7",
      );
    }
    expect(
      screen.queryByRole("link", { name: t.actions.label("Edit", name) }),
    ).not.toBeInTheDocument();
  });

  it("links only the company and position, leaving the other cells and the card's other lines as text", () => {
    renderList([buildApplication({ city: "Berlin", appliedAt })]);
    const name = t.name({ companyName: "Acme", positionTitle: "Engineer" });

    const [row] = getRows(getTable());
    const cells = within(row!).getAllByRole("cell");
    expect(within(row!).getAllByRole("link")).toHaveLength(1);
    expect(within(cells[2]!).getByRole("link", { name })).toHaveTextContent(/^AcmeEngineer/);
    for (const textCell of [cells[1], cells[3], cells[5]]) {
      expect(within(textCell!).queryByRole("link")).not.toBeInTheDocument();
    }
    const [card] = getCards();
    expect(within(card!).getAllByRole("link")).toHaveLength(1);
    expect(within(card!).getByRole("link", { name })).toHaveTextContent(/^Acme$/);
  });

  it("offers each row's actions named after its application", () => {
    renderList([buildApplication({ companyName: "Globex", positionTitle: "SRE" })]);
    const name = t.name({ companyName: "Globex", positionTitle: "SRE" });

    for (const container of [getTable(), ...getCards()]) {
      for (const action of [t.actions.archive, t.actions.delete]) {
        expect(
          within(container).getByRole("button", { name: t.actions.label(action, name) }),
        ).toBeVisible();
      }
      expect(
        within(container).getByRole("button", {
          name: t.statusChange.trigger(t.status.applied, name),
        }),
      ).toBeVisible();
    }
  });

  it("marks the active view as current and links to the archived one", () => {
    renderList([buildApplication()]);
    const views = screen.getByRole("navigation", { name: t.views.label });

    expect(within(views).getByRole("link", { name: t.views.active })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(views).getByRole("link", { name: t.views.archived })).toHaveAttribute(
      "href",
      "/list?view=archived",
    );
  });

  it("shows archived applications under their own name, each offering to restore it", () => {
    renderList([buildApplication({ archivedAt: appliedAt })], { isArchived: true });
    const name = t.name({ companyName: "Acme", positionTitle: "Engineer" });

    for (const container of [getTable(t.views.archived), ...getCards(t.views.archived)]) {
      expect(
        within(container).getByRole("button", { name: t.actions.label(t.actions.unarchive, name) }),
      ).toBeVisible();
    }
    expect(
      within(screen.getByRole("navigation", { name: t.views.label })).getByRole("link", {
        name: t.views.archived,
      }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("counts days since contact instead of waiting on the archived list", () => {
    renderList(
      [
        buildApplication({
          status: "rejected",
          lastContactAt: getDaysBeforeNow(60),
          archivedAt: appliedAt,
        }),
      ],
      { isArchived: true },
    );
    const table = getTable(t.views.archived);

    expect(within(table).getByRole("columnheader", { name: t.columns.sinceContact })).toBeVisible();
    expect(
      within(table).queryByRole("columnheader", { name: t.columns.waiting }),
    ).not.toBeInTheDocument();
    const [row] = getRows(table);
    const cell = within(row!).getAllByRole("cell")[5];
    expect(cell).toHaveTextContent(t.waiting.days(60));
    expect(cell).not.toHaveClass("font-semibold");
  });

  it("says so when nothing is archived", () => {
    renderList([], { isArchived: true });

    expect(screen.getByRole("heading", { name: t.emptyArchived.title })).toBeVisible();
    expect(screen.queryByRole("heading", { name: t.empty.title })).not.toBeInTheDocument();
  });

  it("says nothing matches when the filters let no row through", () => {
    renderList([], { isFilteredToNothing: true });

    expect(screen.getByRole("heading", { name: t.nothingMatches.title })).toBeVisible();
    expect(screen.getByText(t.nothingMatches.description)).toBeVisible();
    expect(screen.queryByRole("heading", { name: t.empty.title })).not.toBeInTheDocument();
  });

  it("offers more rows only while some are left", () => {
    renderList([buildApplication()], { showMoreHref: "/list?shown=100" });

    expect(screen.getByRole("link", { name: t.showMore })).toHaveAttribute(
      "href",
      "/list?shown=100",
    );
  });

  it("offers no more rows once all are shown", () => {
    renderList([buildApplication()]);

    expect(screen.queryByRole("link", { name: t.showMore })).not.toBeInTheDocument();
  });

  it("marks the column the list is ordered by, and links every header to its order", () => {
    renderList([buildApplication()]);

    const applied = screen.getByRole("columnheader", { name: t.columns.appliedAt });
    expect(applied).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("columnheader", { name: t.columns.city })).not.toHaveAttribute(
      "aria-sort",
    );
    expect(screen.getByRole("link", { name: t.columns.city })).toHaveAttribute(
      "href",
      "/list?sort=city",
    );
  });

  it("counts what the filters let through out of the whole view", () => {
    renderList([buildApplication()], { controls });

    expect(screen.getByRole("search")).toBeVisible();
    expect(screen.getByText(t.countFiltered(15, 28))).toBeVisible();
  });

  it("counts the whole view while nothing filters it", () => {
    renderList([buildApplication()], {
      controls: { ...controls, isFiltered: false, matching: 28 },
    });

    expect(screen.getByText(t.count(28))).toBeVisible();
  });

  it("shows each application as a card: company and day applied, position and city, status and actions, no waiting", () => {
    renderList([
      buildApplication({
        companyName: "Globex",
        positionTitle: "Platform Engineer",
        city: "Berlin",
        workMode: "hybrid",
        status: "interview",
        appliedAt,
        lastContactAt: null,
      }),
      buildApplication({ companyName: "Acme", positionTitle: "Backend Engineer", city: null }),
    ]);
    const name = t.name({ companyName: "Globex", positionTitle: "Platform Engineer" });

    const [globex, acme] = getCards();
    if (!globex || !acme) {
      throw new Error("expected two cards");
    }
    expect(within(globex).getByRole("link", { name })).toHaveTextContent("Globex");
    expect(globex).not.toHaveTextContent(t.waiting.daysSpoken(14));
    expect(
      within(globex).getByText(t.positionAndCity("Platform Engineer", "Berlin")),
    ).toBeVisible();
    expect(globex).not.toHaveTextContent(t.workMode.hybrid);
    expect(within(globex).getByText(formatShortDay(appliedAt, TIME_ZONE, now))).toHaveAttribute(
      "datetime",
      "2026-09-01",
    );
    expect(
      within(globex).getByRole("button", {
        name: t.statusChange.trigger(t.status.interview, name),
      }),
    ).toBeVisible();
    expect(within(acme).getByText("Backend Engineer")).toBeVisible();
  });

  // The table's Waiting cell; cards show the day applied instead.
  function getWaitingCell() {
    const [row] = getRows(getTable());
    const cell = row && within(row).getAllByRole("cell")[5];
    if (!cell) {
      throw new Error("expected one row");
    }
    return cell;
  }

  it(`marks a wait of ${LONG_WAIT_DAYS} days in the foreground colour and weight 600`, () => {
    renderList([buildApplication({ appliedAt: getDaysBeforeNow(LONG_WAIT_DAYS) })]);

    const cell = getWaitingCell();
    expect(cell).toHaveTextContent(t.waiting.days(LONG_WAIT_DAYS));
    expect(cell).toHaveClass("font-semibold", "text-foreground");
    expect(cell).not.toHaveClass("text-muted-foreground");
  });

  it(`leaves a wait of ${LONG_WAIT_DAYS - 1} days muted`, () => {
    renderList([buildApplication({ appliedAt: getDaysBeforeNow(LONG_WAIT_DAYS - 1) })]);

    const cell = getWaitingCell();
    expect(cell).toHaveTextContent(t.waiting.days(LONG_WAIT_DAYS - 1));
    expect(cell).toHaveClass("text-muted-foreground");
    expect(cell).not.toHaveClass("font-semibold");
  });

  it("orders the cards through the sort select, showing the order the list is in", async () => {
    renderList([buildApplication()], { controls });
    const user = userEvent.setup();
    const select = screen.getByRole("combobox", { name: t.sort.label });

    expect(select).toHaveDisplayValue(t.sort.option.applied.desc);
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([t.sort.option.applied.desc, t.sort.option.company.asc]);

    await user.selectOptions(select, t.sort.option.company.asc);

    expect(mockPush).toHaveBeenCalledWith("/list?sort=company&dir=asc", { scroll: false });
  });

  it("offers no search or filters for an empty view", () => {
    renderList([]);

    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: t.filters.label })).not.toBeInTheDocument();
  });

  describe("selecting rows", () => {
    const selectionText = t.selection;
    const globex = buildApplication({
      id: "00000000-0000-4000-8000-0000000000b1",
      companyName: "Globex",
      status: "applied",
    });
    const hooli = buildApplication({
      id: "00000000-0000-4000-8000-0000000000b2",
      companyName: "Hooli",
      status: "applied",
    });
    const initech = buildApplication({
      id: "00000000-0000-4000-8000-0000000000b3",
      companyName: "Initech",
      status: "interview",
    });

    // In the table; the cards on narrow carry the same checkbox.
    function getRowCheckbox(application: Application) {
      return within(getTable()).getByRole("checkbox", {
        name: selectionText.row(t.name(application)),
      });
    }

    function getHeaderCheckbox() {
      return screen.getByRole("checkbox", { name: selectionText.shown });
    }

    function getBar(count: number) {
      return screen.getByRole("region", { name: selectionText.count(count) });
    }

    function queryActions() {
      return screen.queryByRole("button", { name: selectionText.changeStatus });
    }

    it("offers the actions only while rows are ticked, and announces how many are", async () => {
      renderList([globex, hooli]);
      const user = userEvent.setup();
      expect(queryActions()).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("");

      await user.click(getRowCheckbox(globex));

      expect(screen.getByRole("status")).toHaveTextContent(selectionText.count(1));
      const bar = getBar(1);
      for (const action of [
        selectionText.changeStatus,
        selectionText.archive,
        selectionText.delete,
      ]) {
        expect(within(bar).getByRole("button", { name: action })).toBeVisible();
      }
      const [globexCard] = getCards();
      expect(
        within(globexCard!).getByRole("checkbox", { name: selectionText.row(t.name(globex)) }),
      ).toBeChecked();

      await user.click(getRowCheckbox(globex));

      expect(queryActions()).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("");
    });

    it("shows the header checkbox mixed while some rows are ticked, ticks every row shown, then none", async () => {
      renderList([globex, hooli]);
      const user = userEvent.setup();
      expect(getHeaderCheckbox()).not.toBeChecked();

      await user.click(getRowCheckbox(globex));
      expect(getHeaderCheckbox()).toBePartiallyChecked();

      await user.click(getHeaderCheckbox());
      expect(getHeaderCheckbox()).toBeChecked();
      expect(getRowCheckbox(hooli)).toBeChecked();
      expect(getBar(2)).toBeVisible();

      await user.click(getHeaderCheckbox());
      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(queryActions()).not.toBeInTheDocument();
    });

    it("offers ticking every matching row, naming how many, once all rows shown are ticked", async () => {
      renderList([globex, hooli], { allMatching: [globex, hooli, initech] });
      const user = userEvent.setup();
      const selectAll = () =>
        screen.queryByRole("button", { name: selectionText.selectAllMatching(3) });

      await user.click(getRowCheckbox(globex));
      expect(selectAll()).not.toBeInTheDocument();
      await user.click(getHeaderCheckbox());
      await user.click(selectAll()!);

      expect(getBar(3)).toBeVisible();
      expect(selectAll()).not.toBeInTheDocument();
    });

    it("keeps the selection as rows are added or reordered, and clears it when the search or filters change", async () => {
      const { rerender } = renderList([globex], { allMatching: [globex, hooli] });
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));

      rerender(buildListElement([hooli, globex], { allMatching: [hooli, globex] }));
      expect(getRowCheckbox(globex)).toBeChecked();
      expect(getBar(1)).toBeVisible();

      rerender(
        buildListElement([hooli, globex], {
          allMatching: [hooli, globex],
          selectionScope: "/list?q=o",
        }),
      );
      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(queryActions()).not.toBeInTheDocument();
    });

    it("moves every selected application from the row's own menu, then clears the selection", async () => {
      const bulkActions = buildBulkActions();
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.changeStatus }));
      const menu = screen.getByRole("menu");
      expect(
        within(menu)
          .getAllByRole("menuitem")
          .map((item) => item.textContent),
      ).toEqual(
        [...getLikelyNextStatuses("applied"), ...getOtherNextStatuses("applied")].map(
          (status) => t.status[status],
        ),
      );
      await user.click(within(menu).getByRole("menuitem", { name: t.status.screening }));

      expect(bulkActions.changeStatus).toHaveBeenCalledWith([globex.id, hooli.id], {
        status: "screening",
        isAnotherRound: false,
      });
      await waitFor(() => expect(queryActions()).not.toBeInTheDocument());
    });

    it("offers applications in different statuses every status, in process order", async () => {
      renderList([globex, initech]);
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.changeStatus }));

      expect(
        within(screen.getByRole("menu"))
          .getAllByRole("menuitem")
          .map((item) => item.textContent),
      ).toEqual(applicationStatuses.map((status) => t.status[status]));
    });

    it("archives the selection, and restores it on the archived list", async () => {
      const bulkActions = buildBulkActions();
      const { unmount } = renderList([globex], { bulkActions });
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));
      await user.click(screen.getByRole("button", { name: selectionText.archive }));
      expect(bulkActions.archive).toHaveBeenCalledWith([globex.id]);
      unmount();

      renderList([globex], { bulkActions, isArchived: true });
      await user.click(
        within(getTable(t.views.archived)).getByRole("checkbox", {
          name: selectionText.row(t.name(globex)),
        }),
      );
      expect(screen.queryByRole("button", { name: selectionText.archive })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: selectionText.unarchive }));
      expect(bulkActions.unarchive).toHaveBeenCalledWith([globex.id]);
    });

    it("deletes only once confirmed, naming how many and that it cannot be undone", async () => {
      const bulkActions = buildBulkActions();
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.delete }));
      const confirm = screen.getByRole("alertdialog", {
        name: selectionText.deleteDialog.title(2),
      });
      expect(confirm).toHaveTextContent(selectionText.deleteDialog.description(2));
      expect(bulkActions.delete).not.toHaveBeenCalled();
      await user.click(
        within(confirm).getByRole("button", { name: selectionText.deleteDialog.confirm }),
      );

      expect(bulkActions.delete).toHaveBeenCalledWith([globex.id, hooli.id]);
      await waitFor(() => expect(confirm).not.toBeInTheDocument());
    });

    it("says how many were done when some fail, and keeps those selected", async () => {
      const bulkActions = {
        ...buildBulkActions(),
        archive: vi.fn(() => Promise.resolve({ succeededIds: [globex.id] })),
      };
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.archive }));

      expect(await screen.findByRole("alert")).toHaveTextContent(selectionText.partlyFailed(1, 1));
      expect(getRowCheckbox(hooli)).toBeChecked();
      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(screen.getByRole("status")).toHaveTextContent(selectionText.count(1));
    });

    it("asks for another round only from the shared status's own entry", async () => {
      const otherInterview = buildApplication({
        id: "00000000-0000-4000-8000-0000000000b4",
        companyName: "Vandelay",
        status: "interview",
      });
      const bulkActions = buildBulkActions();
      const { unmount } = renderList([initech, otherInterview], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());
      await user.click(screen.getByRole("button", { name: selectionText.changeStatus }));
      await user.click(
        screen.getByRole("menuitem", { name: t.statusChange.again(t.status.interview) }),
      );
      expect(bulkActions.changeStatus).toHaveBeenLastCalledWith([initech.id, otherInterview.id], {
        status: "interview",
        isAnotherRound: true,
      });
      unmount();

      renderList([globex, initech], { bulkActions });
      await user.click(getHeaderCheckbox());
      await user.click(screen.getByRole("button", { name: selectionText.changeStatus }));
      await user.click(screen.getByRole("menuitem", { name: t.status.interview }));
      expect(bulkActions.changeStatus).toHaveBeenLastCalledWith([globex.id, initech.id], {
        status: "interview",
        isAnotherRound: false,
      });
    });

    it("does not bring back a cleared selection when the search or filters return to what they were", async () => {
      const { rerender } = renderList([globex, hooli]);
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));

      rerender(buildListElement([globex, hooli], { selectionScope: "/list?status=applied" }));
      rerender(buildListElement([globex, hooli]));

      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(queryActions()).not.toBeInTheDocument();
    });

    it("keeps rows ticked while an action runs, unticking only those it did", async () => {
      let finishArchiving: (outcome: { succeededIds: string[] }) => void = () => {};
      const bulkActions = {
        ...buildBulkActions(),
        archive: vi.fn(
          () =>
            new Promise<{ succeededIds: string[] }>((resolve) => {
              finishArchiving = resolve;
            }),
        ),
      };
      renderList([globex, hooli, initech], { bulkActions });
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));
      await user.click(screen.getByRole("button", { name: selectionText.archive }));

      await user.click(getRowCheckbox(hooli));
      finishArchiving({ succeededIds: [globex.id] });

      expect(await screen.findByRole("region", { name: selectionText.count(1) })).toBeVisible();
      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(getRowCheckbox(hooli)).toBeChecked();
    });

    it("keeps the delete dialog open until the deletion settles, whatever closes it", async () => {
      let finishDeleting: (outcome: { succeededIds: string[] }) => void = () => {};
      const bulkActions = {
        ...buildBulkActions(),
        delete: vi.fn(
          () =>
            new Promise<{ succeededIds: string[] }>((resolve) => {
              finishDeleting = resolve;
            }),
        ),
      };
      renderList([globex], { bulkActions });
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));
      await user.click(screen.getByRole("button", { name: selectionText.delete }));
      await user.click(screen.getByRole("button", { name: selectionText.deleteDialog.confirm }));

      const confirm = screen.getByRole("alertdialog", {
        name: selectionText.deleteDialog.title(1),
      });
      expect(
        within(confirm).getByRole("button", { name: selectionText.deleteDialog.cancel }),
      ).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(confirm).toBeInTheDocument();

      finishDeleting({ succeededIds: [globex.id] });
      await waitForElementToBeRemoved(confirm);
    });

    it("keeps the whole selection and says nothing changed when nothing was done", async () => {
      const bulkActions = {
        ...buildBulkActions(),
        archive: vi.fn(() => Promise.resolve({ succeededIds: [] })),
      };
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.archive }));

      expect(await screen.findByRole("alert")).toHaveTextContent(selectionText.failed);
      expect(getBar(2)).toBeVisible();
    });

    it("does not claim nothing changed when the request breaks off", async () => {
      const bulkActions = {
        ...buildBulkActions(),
        delete: vi.fn(() => Promise.reject(new Error("offline"))),
      };
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());

      await user.click(screen.getByRole("button", { name: selectionText.delete }));
      await user.click(screen.getByRole("button", { name: selectionText.deleteDialog.confirm }));

      expect(await screen.findByRole("alert")).toHaveTextContent(selectionText.unknown);
      expect(getBar(2)).toBeVisible();
    });

    it("forgets what the last action came to once the selection is changed", async () => {
      const bulkActions = {
        ...buildBulkActions(),
        archive: vi.fn(() => Promise.resolve({ succeededIds: [globex.id] })),
      };
      renderList([globex, hooli], { bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());
      await user.click(screen.getByRole("button", { name: selectionText.archive }));
      expect(await screen.findByRole("alert")).toHaveTextContent(selectionText.partlyFailed(1, 1));

      await user.click(screen.getByRole("button", { name: selectionText.clear }));
      await user.click(getRowCheckbox(hooli));

      expect(getBar(1)).toBeVisible();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("forgets a row that stops matching, so it is not ticked again when it matches once more", async () => {
      const { rerender } = renderList([globex, hooli]);
      const user = userEvent.setup();
      await user.click(getRowCheckbox(globex));

      rerender(buildListElement([hooli]));
      rerender(buildListElement([globex, hooli]));

      expect(getRowCheckbox(globex)).not.toBeChecked();
      expect(queryActions()).not.toBeInTheDocument();
    });

    it(`sends a selection larger than ${MAX_BULK_APPLICATIONS} in batches, one after another`, async () => {
      const many = Array.from({ length: MAX_BULK_APPLICATIONS + 1 }, (_, index) =>
        buildApplication({
          id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          companyName: `Company ${index}`,
        }),
      );
      const bulkActions = buildBulkActions();
      renderList(many.slice(0, 1), { allMatching: many, bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());
      await user.click(
        screen.getByRole("button", { name: selectionText.selectAllMatching(many.length) }),
      );

      await user.click(screen.getByRole("button", { name: selectionText.archive }));

      const ids = many.map(({ id }) => id);
      await waitFor(() => expect(bulkActions.archive).toHaveBeenCalledTimes(2));
      expect(bulkActions.archive).toHaveBeenNthCalledWith(1, ids.slice(0, MAX_BULK_APPLICATIONS));
      expect(bulkActions.archive).toHaveBeenNthCalledWith(2, ids.slice(MAX_BULK_APPLICATIONS));
      await waitFor(() => expect(queryActions()).not.toBeInTheDocument());
    });

    it("unticks the batches done and says the rest is unknown when a later batch breaks off", async () => {
      const many = Array.from({ length: MAX_BULK_APPLICATIONS + 1 }, (_, index) =>
        buildApplication({
          id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          companyName: `Company ${index}`,
        }),
      );
      const bulkActions = {
        ...buildBulkActions(),
        archive: vi
          .fn<ApplicationBulkActions["archive"]>()
          .mockImplementationOnce((ids) => Promise.resolve({ succeededIds: ids }))
          .mockImplementationOnce(() => Promise.reject(new Error("timed out"))),
      };
      renderList(many.slice(0, 1), { allMatching: many, bulkActions });
      const user = userEvent.setup();
      await user.click(getHeaderCheckbox());
      await user.click(
        screen.getByRole("button", { name: selectionText.selectAllMatching(many.length) }),
      );

      await user.click(screen.getByRole("button", { name: selectionText.archive }));

      expect(await screen.findByRole("alert")).toHaveTextContent(selectionText.unknown);
      expect(getBar(1)).toBeVisible();
    });
  });
});
