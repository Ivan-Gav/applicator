import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { messages } from "@/ui/messages";
import { ApplicationFilters, type ApplicationFiltersProps } from "./ApplicationFilters";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockPush = vi.fn();
const t = messages.applications;

beforeEach(() => {
  mockPush.mockReset();
  vi.mocked(useRouter).mockReturnValue({ push: mockPush } as unknown as ReturnType<
    typeof useRouter
  >);
});

const appliedDate = {
  from: null,
  to: null,
  baseHref: "/list",
  fromParam: "from",
  toParam: "to",
  shownParam: "shown",
  today: "2026-12-22",
};

function renderFilters(overrides: Partial<ApplicationFiltersProps> = {}) {
  render(
    <ApplicationFilters
      statuses={[
        { status: "applied", count: 3, isOn: true, href: "/list?applied-off" },
        { status: "rejected", count: 12, isOn: false, href: "/list?rejected-on" },
      ]}
      waitingLong={null}
      cities={null}
      countries={null}
      appliedDate={appliedDate}
      clearHref={null}
      {...overrides}
    />,
  );
  return {
    group: screen.getByRole("group", { name: t.filters.label }),
    user: userEvent.setup(),
  };
}

describe("ApplicationFilters", () => {
  it("offers each status as a toggle with its count, pressed while it filters", () => {
    const { group } = renderFilters();

    expect(within(group).getByRole("button", { name: `${t.status.applied} 3` })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(group).getByRole("button", { name: `${t.status.rejected} 12` })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches a filter by going to the list with it switched", async () => {
    const { group, user } = renderFilters();

    await user.click(within(group).getByRole("button", { name: `${t.status.rejected} 12` }));

    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/list?rejected-on", { scroll: false });
  });

  it("offers the long-wait filter with its count only when given one", () => {
    renderFilters({ waitingLong: { isOn: false, href: "/list?waiting=long", count: 6 } });

    expect(
      screen.getByRole("button", { name: `${t.filters.waitingLong(LONG_WAIT_DAYS)} 6` }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("leaves the long-wait filter out when none waits long", () => {
    renderFilters();

    expect(screen.queryByText(t.filters.waitingLong(LONG_WAIT_DAYS))).not.toBeInTheDocument();
  });

  it("names the chosen cities on the city menu, and ticks them inside", async () => {
    const { user } = renderFilters({
      cities: [
        { name: "Berlin", count: 1, isOn: false, href: "/list?city=Berlin&city=Munich" },
        { name: "Munich", count: 3, isOn: true, href: "/list" },
      ],
    });

    await user.click(screen.getByRole("button", { name: t.filters.cities(["Munich"]) }));

    expect(screen.getByRole("menuitemcheckbox", { name: "Berlin 1" })).not.toBeChecked();
    expect(screen.getByRole("menuitemcheckbox", { name: "Munich 3" })).toBeChecked();
  });

  it("switches a city by going to the list with it switched, and stays open for the next", async () => {
    const { user } = renderFilters({
      cities: [
        { name: "Berlin", count: 1, isOn: false, href: "/list?city=Berlin" },
        { name: "Munich", count: 3, isOn: false, href: "/list?city=Munich" },
      ],
    });

    await user.click(screen.getByRole("button", { name: t.filters.cities([]) }));
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Berlin 1" }));

    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/list?city=Berlin", { scroll: false });
    expect(screen.getByRole("menu")).toBeVisible();
  });

  it("counts the chosen cities on the menu when there are several", () => {
    renderFilters({
      cities: [
        { name: "Berlin", count: 1, isOn: true, href: "/list?city=Munich" },
        { name: "Munich", count: 3, isOn: true, href: "/list?city=Berlin" },
      ],
    });

    expect(
      screen.getByRole("button", { name: t.filters.cities(["Berlin", "Munich"]) }),
    ).toBeVisible();
  });

  it("leaves the city filter out when no application has a city", () => {
    renderFilters();

    expect(screen.queryByRole("button", { name: t.filters.cities([]) })).not.toBeInTheDocument();
  });

  it("names the chosen countries on the country menu, and switches one like a city", async () => {
    const { user } = renderFilters({
      countries: [
        { name: "Austria", count: 2, isOn: false, href: "/list?country=Austria&country=Germany" },
        { name: "Germany", count: 5, isOn: true, href: "/list" },
      ],
    });

    await user.click(screen.getByRole("button", { name: t.filters.countries(["Germany"]) }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Germany 5" })).toBeChecked();
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Austria 2" }));

    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/list?country=Austria&country=Germany", {
      scroll: false,
    });
  });

  it("leaves the country filter out when no application has a country", () => {
    renderFilters();

    expect(screen.queryByRole("button", { name: t.filters.countries([]) })).not.toBeInTheDocument();
  });

  it("offers both ends of the date applied", () => {
    renderFilters({ appliedDate: { ...appliedDate, from: "2026-09-01" } });

    const dates = screen.getByRole("group", { name: t.filters.appliedDate.label });
    expect(within(dates).getByLabelText(t.filters.appliedDate.from)).toHaveValue("2026-09-01");
    expect(within(dates).getByLabelText(t.filters.appliedDate.to)).toHaveValue("");
  });

  it("offers to clear the filters only while some are on", () => {
    renderFilters({ clearHref: "/list" });

    expect(screen.getByRole("link", { name: t.filters.clear })).toHaveAttribute("href", "/list");
  });
});
