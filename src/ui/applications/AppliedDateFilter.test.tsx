import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASKED_HREF_EVENT, startsOverProps } from "@/ui/asked-href";
import { FilterChip } from "@/ui/FilterChip";
import { messages } from "@/ui/messages";
import { AppliedDateFilter, type AppliedDateFilterProps } from "./AppliedDateFilter";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockPush = vi.fn();
const t = messages.applications.filters.appliedDate;
const props: AppliedDateFilterProps = {
  from: null,
  to: null,
  baseHref: "/list?status=applied",
  fromParam: "from",
  toParam: "to",
  shownParam: "shown",
  today: "2026-12-22",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(useRouter).mockReturnValue({ push: mockPush } as unknown as ReturnType<
    typeof useRouter
  >);
});

afterEach(() => {
  vi.useRealTimers();
  mockPush.mockReset();
  window.history.replaceState(null, "", "/");
});

function mountChip(href: string) {
  render(
    <FilterChip isOn={false} href={href} count={1}>
      Interview
    </FilterChip>,
  );
  return screen.getByRole("button", { name: /Interview/ });
}

function renderFilter(overrides: Partial<AppliedDateFilterProps> = {}) {
  const view = render(<AppliedDateFilter {...props} {...overrides} />);
  return {
    view,
    from: screen.getByLabelText(t.from),
    to: screen.getByLabelText(t.to),
  };
}

async function waitForPause() {
  await act(() => vi.advanceTimersByTimeAsync(1000));
}

describe("AppliedDateFilter", () => {
  it("leads to the list with the day added once changing pauses, keeping the rest of it", async () => {
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "0002-09-01" } });
    fireEvent.change(from, { target: { value: "2026-09-01" } });
    expect(mockPush).not.toHaveBeenCalled();
    await waitForPause();

    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/list?status=applied&from=2026-09-01", {
      scroll: false,
    });
  });

  it("sends both ends, and leaves out an end that is emptied", async () => {
    const { from, to } = renderFilter({ from: "2026-09-01", to: "2026-09-30" });

    fireEvent.change(from, { target: { value: "" } });
    await waitForPause();
    expect(mockPush).toHaveBeenLastCalledWith("/list?status=applied&to=2026-09-30", {
      scroll: false,
    });

    fireEvent.change(to, { target: { value: "2026-10-31" } });
    await waitForPause();
    expect(mockPush).toHaveBeenLastCalledWith("/list?status=applied&to=2026-10-31", {
      scroll: false,
    });
  });

  it("tells the page where it is about to lead", async () => {
    const handleAsk = vi.fn();
    document.addEventListener(ASKED_HREF_EVENT, handleAsk);
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    await waitForPause();
    document.removeEventListener(ASKED_HREF_EVENT, handleAsk);

    expect(handleAsk).toHaveBeenCalledOnce();
    expect(handleAsk.mock.calls[0]?.[0]).toMatchObject({
      detail: "/list?status=applied&from=2026-09-01",
    });
  });

  it("keeps a day changed meanwhile when the list it sent arrives", async () => {
    const { view, from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    await waitForPause();
    fireEvent.change(from, { target: { value: "2026-09-02" } });
    view.rerender(<AppliedDateFilter {...props} from="2026-09-01" />);

    expect(from).toHaveValue("2026-09-02");
  });

  it("takes the days of a list it did not send, such as after going back", () => {
    const { view, from, to } = renderFilter({ from: "2026-09-01" });

    view.rerender(<AppliedDateFilter {...props} to="2026-10-31" />);

    expect(from).toHaveValue("");
    expect(to).toHaveValue("2026-10-31");
  });

  it("drops a change still waiting when a link starts the list over", async () => {
    render(
      <a href="/list" onClick={(event) => event.preventDefault()} {...startsOverProps}>
        Clear
      </a>,
    );
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    fireEvent.click(screen.getByRole("link", { name: "Clear" }));
    await waitForPause();

    expect(mockPush).not.toHaveBeenCalled();
    expect(from).toHaveValue("");
  });

  it("keeps a filter picked while a change waits, sending the day with it", async () => {
    const chip = mountChip("/list?status=interview&shown=100");
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    fireEvent.click(chip);
    await waitForPause();

    expect(mockPush.mock.calls).toEqual([
      ["/list?status=interview&shown=100", { scroll: false }],
      ["/list?status=interview&from=2026-09-01", { scroll: false }],
    ]);
  });

  it("sends a day again when a filter picked before its list arrives would drop it", async () => {
    const chip = mountChip("/list?status=interview");
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    await waitForPause();
    fireEvent.click(chip);
    await waitForPause();

    expect(mockPush.mock.calls).toEqual([
      ["/list?status=applied&from=2026-09-01", { scroll: false }],
      ["/list?status=interview", { scroll: false }],
      ["/list?status=interview&from=2026-09-01", { scroll: false }],
    ]);
  });

  it("sends nothing again once its own list has arrived", async () => {
    const chip = mountChip("/list?status=interview&from=2026-09-01");
    const { view, from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    await waitForPause();
    view.rerender(<AppliedDateFilter {...props} from="2026-09-01" />);
    fireEvent.click(chip);
    await waitForPause();

    expect(mockPush).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenLastCalledWith("/list?status=interview&from=2026-09-01", {
      scroll: false,
    });
  });

  it("drops a change still waiting when going back, taking the days of the address", async () => {
    const { from, to } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    window.history.replaceState(null, "", "/list?status=applied&to=2026-10-01");
    fireEvent.popState(window);
    await waitForPause();

    expect(mockPush).not.toHaveBeenCalled();
    expect(from).toHaveValue("");
    expect(to).toHaveValue("2026-10-01");
  });

  it("shows All time pressed while no end is set", () => {
    const { view } = renderFilter();
    const allTime = screen.getByRole("button", { name: t.allTime });
    expect(allTime).toHaveAttribute("aria-pressed", "true");

    view.rerender(<AppliedDateFilter {...props} to="2026-09-30" />);

    expect(allTime).toHaveAttribute("aria-pressed", "false");
  });

  it("empties both ends at once with All time, keeping the rest of the list", () => {
    const { from, to } = renderFilter({ from: "2026-09-01", to: "2026-09-30" });

    fireEvent.click(screen.getByRole("button", { name: t.allTime }));

    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/list?status=applied", { scroll: false });
    expect(from).toHaveValue("");
    expect(to).toHaveValue("");
  });

  it("drops a change still waiting with All time, sending nothing when no end was set", async () => {
    const { from } = renderFilter();

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    fireEvent.click(screen.getByRole("button", { name: t.allTime }));
    await waitForPause();

    expect(mockPush).not.toHaveBeenCalled();
    expect(from).toHaveValue("");
  });

  it("offers no day after today, and no end before the other", () => {
    const { from, to } = renderFilter({ from: "2026-09-01", to: "2026-09-30" });

    expect(from).toHaveAttribute("max", "2026-09-30");
    expect(to).toHaveAttribute("min", "2026-09-01");
    expect(to).toHaveAttribute("max", "2026-12-22");
  });
});
