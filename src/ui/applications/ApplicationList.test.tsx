import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/domain/application/model";
import { formatDay, formatShortDay } from "@/lib/date";
import { buildApplication } from "@/test/application.fixture";
import { messages } from "@/ui/messages";
import { ApplicationSort, LONG_WAIT_DAYS, SortDirection } from "@/domain/application/list";
import type { SortLink } from "@/ui/SortableHead";
import type { SortOption } from "@/ui/SortSelect";
import { type ApplicationListControls, ApplicationList } from "./ApplicationList";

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
};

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

function renderList(
  applications: Application[],
  {
    isArchived = false,
    isFilteredToNothing = false,
    showMoreHref = null,
    controls = null,
  }: ListOptions = {},
) {
  render(
    <ApplicationList
      applications={applications}
      isArchived={isArchived}
      isFilteredToNothing={isFilteredToNothing}
      showMoreHref={showMoreHref}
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
    />,
  );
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
    expect(cells.slice(0, 3).map((cell) => cell.textContent)).toEqual([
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
    expect(cells[4]).toHaveTextContent(t.waiting.daysSpoken(14));
    expect(newest).not.toHaveTextContent("Not for the row");
    expect(newest).not.toHaveTextContent("60,000");
    expect(within(oldest).getAllByRole("cell")[0]).toHaveTextContent(t.notApplied);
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
    expect(within(waiting!).getAllByRole("cell")[4]).toHaveTextContent(t.waiting.days(76));
    expect(within(closed!).getAllByRole("cell")[4]).toHaveTextContent(t.waiting.none);
    expect(within(closed!).getAllByRole("cell")[4]).toHaveTextContent(t.waiting.noneSpoken);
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
    const cell = within(row!).getAllByRole("cell")[4];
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
    const cell = row && within(row).getAllByRole("cell")[4];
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
});
