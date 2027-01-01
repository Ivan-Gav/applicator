import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChartSeries,
  ChartStep,
  LISTED_CITY_COUNT,
  type DashboardApplication,
  type DashboardQuery,
  DashboardRange,
  defaultDashboardQuery,
} from "@/domain/application/dashboard";
import type { ApplicationStatus } from "@/domain/application/model";
import { stubNarrowViewport } from "@/test/viewport";
import { messages } from "@/ui/messages";
import { DashboardView } from "./DashboardView";

const t = messages.dashboard;
const now = new Date("2026-11-10T12:00:00.000Z");
const toInstant = (day: string) => new Date(`${day}T09:00:00.000Z`);

let nextId = 0;

function buildSentApplication(
  day: string,
  status: ApplicationStatus = "applied",
  overrides: Partial<DashboardApplication> = {},
): DashboardApplication {
  nextId += 1;
  return {
    id: `a${nextId}`,
    companyName: `Company ${nextId}`,
    positionTitle: "Engineer",
    status,
    appliedAt: toInstant(day),
    lastContactAt: null,
    archivedAt: null,
    source: null,
    city: null,
    country: null,
    history: [{ status: "applied", occurredAt: toInstant(day) }],
    ...overrides,
  };
}

function renderView(
  applications: readonly DashboardApplication[],
  query: Partial<DashboardQuery> = {},
) {
  const mockOnQueryChange = vi.fn();
  render(
    <DashboardView
      applications={applications}
      query={{ ...defaultDashboardQuery, ...query }}
      onQueryChange={mockOnQueryChange}
      applicationHref={(id) => `/applications/${id}`}
      waitingListHref="/applications?status=applied"
      now={now}
      timeZone="UTC"
    />,
  );
  return { onQueryChange: mockOnQueryChange, user: userEvent.setup() };
}

function getCard(title: string) {
  return screen.getByRole("region", { name: title });
}

describe("DashboardView", () => {
  it("shows the headline numbers of the period", () => {
    renderView([
      buildSentApplication("2026-10-01", "screening", {
        history: [
          { status: "applied", occurredAt: toInstant("2026-10-01") },
          { status: "screening", occurredAt: toInstant("2026-10-04") },
        ],
      }),
      buildSentApplication("2026-10-20"),
      buildSentApplication("2026-10-21", "draft", { appliedAt: null }),
    ]);

    const summary = getCard(t.summary.title);
    expect(within(summary).getByText("3")).toBeVisible();
    expect(within(summary).getByText(t.summary.sentAndDrafts(2, 1))).toBeVisible();
    expect(within(summary).getByText("1 Oct 2026 – 10 Nov 2026")).toBeVisible();
    const statuses = within(summary).getByRole("list", { name: t.summary.statuses });
    expect(within(statuses).getAllByRole("listitem")).toHaveLength(8);

    const first = getCard(t.firstResponse.title);
    expect(within(first).getByText("3")).toBeVisible();
    expect(within(first).getByText(t.firstResponse.answers(1))).toBeVisible();

    const rate = getCard(t.responseRate.title);
    expect(within(rate).getByText(t.responseRate.answered(1, 2))).toBeVisible();
    expect(within(rate).getByText("1 Oct 2026 – 10 Nov 2026")).toBeVisible();
  });

  it("counts today's answer to an earlier application in the summary of today", () => {
    renderView(
      [
        buildSentApplication("2026-11-10"),
        buildSentApplication("2026-10-01", "rejected", {
          history: [
            { status: "applied", occurredAt: toInstant("2026-10-01") },
            { status: "rejected", occurredAt: toInstant("2026-11-10") },
          ],
        }),
      ],
      { range: DashboardRange.Today },
    );

    const statuses = within(getCard(t.summary.title)).getByRole("list", {
      name: t.summary.statuses,
    });
    const boxes = within(statuses)
      .getAllByRole("listitem")
      .map((box) => box.textContent);
    const statusText = messages.applications.status;
    expect(boxes).toContain(`${statusText.applied}1`);
    expect(boxes).toContain(`${statusText.rejected}1`);
  });

  it("offers all time, today, this week and this month", async () => {
    const { onQueryChange, user } = renderView([buildSentApplication("2026-10-01")]);
    const period = screen.getByRole("group", { name: t.period.label });

    expect(
      within(period)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([
      t.period.ranges[DashboardRange.All],
      t.period.ranges[DashboardRange.Today],
      t.period.ranges[DashboardRange.ThisWeek],
      t.period.ranges[DashboardRange.ThisMonth],
    ]);

    await user.click(
      within(period).getByRole("button", { name: t.period.ranges[DashboardRange.ThisWeek] }),
    );
    expect(onQueryChange).toHaveBeenCalledWith(
      expect.objectContaining({ range: DashboardRange.ThisWeek, from: null, to: null }),
    );
  });

  it("says when nothing was answered and nothing waits", () => {
    renderView([]);

    expect(within(getCard(t.firstResponse.title)).getByText(t.firstResponse.none)).toBeVisible();
    expect(
      within(getCard(t.responseRate.title)).getByText(t.responseRate.answered(0, 0)),
    ).toBeVisible();
    expect(within(getCard(t.waiting.title)).getByText(t.waiting.none)).toBeVisible();
  });

  it("shows no percentages while fewer than twenty were sent", () => {
    renderView([buildSentApplication("2026-10-01", "applied", { source: "LinkedIn" })]);

    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  });

  it("shows percentages once twenty were sent", () => {
    renderView(
      Array.from({ length: 20 }, () =>
        buildSentApplication("2026-10-01", "applied", { source: "LinkedIn" }),
      ),
    );

    expect(within(getCard(t.breakdown.bySource)).getByText("100%")).toBeVisible();
    const rate = getCard(t.responseRate.title);
    expect(within(rate).getByText("0%")).toBeVisible();
    expect(within(rate).getByText(t.responseRate.answered(0, 20))).toBeVisible();
  });

  it("names a step that does not fit the period and keeps it from being chosen", async () => {
    const { onQueryChange, user } = renderView([buildSentApplication("2026-10-01")], {
      range: DashboardRange.Custom,
      from: "2026-10-05",
      to: "2026-10-20",
      step: ChartStep.Month,
    });
    const steps = screen.getByRole("group", { name: t.overTime.steps.label });
    const month = within(steps).getByRole("button", { name: t.overTime.steps.month });

    expect(month).toHaveAttribute("aria-disabled", "true");
    expect(month).toHaveAttribute("title", t.overTime.stepTooLong.month);
    expect(within(steps).getByRole("button", { name: t.overTime.steps.week })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(month);
    expect(onQueryChange).not.toHaveBeenCalled();
  });

  describe("on a narrow screen", () => {
    beforeEach(() => {
      stubNarrowViewport();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("disables day over three months, for too many points, and shows weeks instead", async () => {
      const { onQueryChange, user } = renderView([buildSentApplication("2026-08-10")], {
        range: DashboardRange.All,
        step: ChartStep.Day,
      });
      const steps = screen.getByRole("group", { name: t.overTime.steps.label });
      const day = within(steps).getByRole("button", { name: t.overTime.steps.day });

      expect(day).toHaveAttribute("aria-disabled", "true");
      expect(day).toHaveAttribute("title", t.overTime.tooManyPoints);
      expect(within(steps).getByRole("button", { name: t.overTime.steps.week })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByRole("img", { name: /^Events per week/ })).toBeVisible();

      await user.click(day);
      expect(onQueryChange).not.toHaveBeenCalled();
    });

    it("moves a chart in weeks to months when weeks give too many points", () => {
      renderView([buildSentApplication("2025-10-01")], {
        range: DashboardRange.All,
        step: ChartStep.Week,
      });
      const steps = screen.getByRole("group", { name: t.overTime.steps.label });

      expect(within(steps).getByRole("button", { name: t.overTime.steps.week })).toHaveAttribute(
        "title",
        t.overTime.tooManyPoints,
      );
      expect(within(steps).getByRole("button", { name: t.overTime.steps.month })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    it("leaves a step that fits its points alone", () => {
      renderView([buildSentApplication("2026-10-20")], {
        range: DashboardRange.All,
        step: ChartStep.Day,
      });

      expect(
        within(screen.getByRole("group", { name: t.overTime.steps.label })).getByRole("button", {
          name: t.overTime.steps.day,
        }),
      ).toHaveAttribute("aria-pressed", "true");
    });
  });

  it("offers every step that fits on a wide screen, however many points it gives", () => {
    renderView([buildSentApplication("2026-08-10")], {
      range: DashboardRange.All,
      step: ChartStep.Day,
    });

    expect(
      within(screen.getByRole("group", { name: t.overTime.steps.label })).getByRole("button", {
        name: t.overTime.steps.day,
      }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("names the chart's period under its title, as the query sets it", () => {
    const applications = [buildSentApplication("2026-10-01")];

    renderView(applications, { range: DashboardRange.All });
    expect(within(getCard(t.overTime.title)).getByText("1 Oct 2026 – 10 Nov 2026")).toBeVisible();

    renderView(applications, {
      range: DashboardRange.Custom,
      from: "2026-10-05",
      to: "2026-10-20",
    });
    expect(
      within(screen.getAllByRole("region", { name: t.overTime.title })[1]!).getByText(
        "5 Oct 2026 – 20 Oct 2026",
      ),
    ).toBeVisible();
  });

  it("switches a line on or off, keeping the others", async () => {
    const { onQueryChange, user } = renderView([buildSentApplication("2026-10-01")]);

    await user.click(screen.getByRole("checkbox", { name: /^Offers/ }));

    expect(onQueryChange).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [
          ChartSeries.Sent,
          ChartSeries.Interviews,
          ChartSeries.Offers,
          ChartSeries.Rejections,
        ],
      }),
    );
  });

  it("describes the chart by its lines, and asks for one when none is chosen", () => {
    renderView([buildSentApplication("2026-10-01")], { lines: [ChartSeries.Sent] });

    expect(screen.getByRole("img", { name: "Events per week: Sent 1" })).toBeVisible();

    renderView([buildSentApplication("2026-10-01")], { lines: [] });
    expect(screen.getByText(t.overTime.noLines)).toBeVisible();
  });

  it("makes a typed day the start of a custom period", () => {
    const { onQueryChange } = renderView([buildSentApplication("2026-08-10")]);
    const from = screen.getByLabelText(t.period.from);

    expect(from).toHaveValue("2026-08-10");
    // A date input takes its value whole; user-event cannot type into one.
    fireEvent.change(from, { target: { value: "2026-09-01" } });

    expect(onQueryChange).toHaveBeenCalledWith(
      expect.objectContaining({
        range: DashboardRange.Custom,
        from: "2026-09-01",
        to: "2026-11-10",
      }),
    );
  });

  it("links each waiting application, and the rest to the list", () => {
    const applications = Array.from({ length: 7 }, (_, index) =>
      buildSentApplication(`2026-10-0${index + 1}`, "applied", {
        companyName: `Waiting ${index + 1}`,
      }),
    );
    renderView(applications);
    const waiting = getCard(t.waiting.title);

    expect(
      within(waiting).getByRole("link", {
        name: t.waiting.rowLabel({ companyName: "Waiting 1", positionTitle: "Engineer" }),
      }),
    ).toHaveAttribute("href", `/applications/${applications[0]?.id}`);
    expect(within(waiting).getByRole("link", { name: t.waiting.all(7) })).toHaveAttribute(
      "href",
      "/applications?status=applied",
    );
  });

  it("reverses the waiting order", async () => {
    const { user } = renderView([
      buildSentApplication("2026-10-01", "applied", { companyName: "Older" }),
      buildSentApplication("2026-10-09", "applied", { companyName: "Newer" }),
    ]);
    const waiting = getCard(t.waiting.title);
    const getFirstRow = () => within(waiting).getAllByRole("link")[0];

    expect(getFirstRow()).toHaveTextContent("Older");
    await user.click(within(waiting).getByRole("button", { name: t.waiting.sortLabel.asc }));

    expect(getFirstRow()).toHaveTextContent("Newer");
    expect(within(waiting).getByRole("button", { name: t.waiting.sortLabel.desc })).toBeVisible();
  });

  it("groups the cities past the first ten until asked to show all", async () => {
    const cities = Array.from(
      { length: LISTED_CITY_COUNT + 3 },
      (_, index) => `City ${index + 10}`,
    );
    const { user } = renderView([
      ...cities.map((city) => buildSentApplication("2026-10-01", "applied", { city })),
      buildSentApplication("2026-10-01"),
    ]);
    const byCity = getCard(t.breakdown.byCity);

    expect(within(byCity).getByText(t.breakdown.otherCities(3))).toBeVisible();
    expect(within(byCity).getByText(t.breakdown.notSpecified)).toBeVisible();

    await user.click(within(byCity).getByRole("button", { name: t.breakdown.showAll(13) }));

    expect(within(byCity).queryByText(t.breakdown.otherCities(3))).not.toBeInTheDocument();
    expect(within(byCity).getByText("City 22")).toBeVisible();
    expect(within(byCity).getByRole("button", { name: t.breakdown.showFewer })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("counts archived applications once asked to", async () => {
    const { onQueryChange, user } = renderView([buildSentApplication("2026-10-01")]);

    await user.click(screen.getByRole("checkbox", { name: t.period.includeArchived }));

    expect(onQueryChange).toHaveBeenCalledWith(
      expect.objectContaining({ shouldIncludeArchived: true }),
    );
  });
});
