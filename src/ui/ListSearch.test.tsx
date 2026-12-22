import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/ui/messages";
import { announceAskedHref, startsOverProps } from "./asked-href";
import { FilterChip } from "./FilterChip";
import { ListSearch, type ListSearchProps } from "./ListSearch";
import { SortSelect } from "./SortSelect";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockReplace = vi.fn();
const mockPush = vi.fn();
const t = messages.applications.search;
const props: ListSearchProps = {
  label: t.label,
  placeholder: t.placeholder,
  action: "/list",
  name: "q",
  shownParam: "shown",
  value: "",
  hiddenFields: [
    ["status", "applied"],
    ["sort", "company"],
  ],
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(useRouter).mockReturnValue({
    replace: mockReplace,
    push: mockPush,
  } as unknown as ReturnType<typeof useRouter>);
});

afterEach(() => {
  vi.useRealTimers();
  mockReplace.mockReset();
  window.history.replaceState(null, "", "/");
});

function renderSearch(overrides: Partial<ListSearchProps> = {}) {
  const view = render(<ListSearch {...props} {...overrides} />);
  return {
    view,
    field: screen.getByRole("searchbox", { name: t.label }),
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

describe("ListSearch", () => {
  it("searches once typing pauses, keeping the rest of the list's state", async () => {
    const { field, user } = renderSearch();

    await user.type(field, "acme");
    expect(mockReplace).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenCalledExactlyOnceWith(
      "/list?q=acme&status=applied&sort=company",
      {
        scroll: false,
      },
    );
  });

  // A browser submits a lone search field on Enter; jsdom does not, so this submits directly.
  it("searches at once when submitted", async () => {
    const { field, user } = renderSearch();

    await user.type(field, "acme");
    fireEvent.submit(screen.getByRole("search"));

    expect(mockReplace).toHaveBeenCalledExactlyOnceWith(
      "/list?q=acme&status=applied&sort=company",
      {
        scroll: false,
      },
    );
  });

  it("keeps an order or a filter picked while the search waits, before that list arrives", async () => {
    const { user, field } = renderSearch();
    render(
      <>
        <SortSelect
          label="Sort"
          options={[
            {
              sort: "company",
              direction: "asc",
              href: "/list",
              isSelected: true,
              label: "Company",
            },
            {
              sort: "status",
              direction: "asc",
              href: "/list?status=applied&sort=status",
              isSelected: false,
              label: "Status",
            },
          ]}
        />
        <FilterChip isOn={false} href="/list?status=offer&sort=company" count={1}>
          Offer
        </FilterChip>
      </>,
    );

    await user.type(field, "acme");
    await user.selectOptions(screen.getByRole("combobox", { name: "Sort" }), "Status");
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=applied&sort=status", {
      scroll: false,
    });

    await user.type(field, " corp");
    await user.click(screen.getByRole("button", { name: /Offer/ }));
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme+corp&status=offer&sort=company", {
      scroll: false,
    });
  });

  it("keeps a filter announced while the search waits, such as a date", async () => {
    const { user, field } = renderSearch();

    await user.type(field, "acme");
    act(() => announceAskedHref("/list?status=applied&from=2026-09-01"));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=applied&from=2026-09-01", {
      scroll: false,
    });
  });

  it("searches the list shown once the picked one has arrived", async () => {
    const { user, field, view } = renderSearch();
    render(
      <FilterChip isOn={false} href="/list?status=offer" count={1}>
        Offer
      </FilterChip>,
    );
    await user.click(screen.getByRole("button", { name: /Offer/ }));
    view.rerender(<ListSearch {...props} hiddenFields={[["status", "rejected"]]} />);

    await user.type(field, "acme");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=rejected", {
      scroll: false,
    });
  });

  it("starts over at the first page after more rows were shown", async () => {
    const { user, field } = renderSearch();
    render(
      <a
        href="/list?status=applied&sort=company&shown=100"
        onClick={(event) => event.preventDefault()}
      >
        More
      </a>,
    );
    await user.click(screen.getByRole("link", { name: "More" }));

    await user.type(field, "acme");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=applied&sort=company", {
      scroll: false,
    });
  });

  it("drops a picked filter when going back before its list arrives", async () => {
    const { user, field } = renderSearch();
    render(
      <FilterChip isOn={false} href="/list?status=offer" count={1}>
        Offer
      </FilterChip>,
    );
    await user.click(screen.getByRole("button", { name: /Offer/ }));
    window.history.replaceState(null, "", "/list?status=applied&sort=company");
    fireEvent.popState(window);

    await user.type(field, "acme");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=applied&sort=company", {
      scroll: false,
    });
  });

  it("keeps a search already sent when a filter is picked before its list arrives", async () => {
    const { user, field } = renderSearch();
    render(
      <FilterChip isOn={false} href="/list?status=offer" count={1}>
        Offer
      </FilterChip>,
    );
    await user.type(field, "acme");
    await act(() => vi.advanceTimersByTimeAsync(300));
    await user.click(screen.getByRole("button", { name: /Offer/ }));
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?q=acme&status=offer", { scroll: false });
  });

  it("drops a search on its way when a link starts the list over", async () => {
    const { user, field } = renderSearch();
    render(
      <a href="/list" onClick={(event) => event.preventDefault()} {...startsOverProps}>
        Clear
      </a>,
    );
    await user.type(field, "acme");
    await act(() => vi.advanceTimersByTimeAsync(300));
    await user.click(screen.getByRole("link", { name: "Clear" }));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenCalledOnce();
    expect(field).toHaveValue("");
  });

  it("leaves a blank search out of the URL", async () => {
    const { field, user } = renderSearch({ value: "acme" });

    await user.clear(field);
    await user.type(field, "   ");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(mockReplace).toHaveBeenLastCalledWith("/list?status=applied&sort=company", {
      scroll: false,
    });
  });

  it("takes on a search the URL got from elsewhere, such as clearing the filters", () => {
    const { view, field } = renderSearch({ value: "acme" });

    view.rerender(<ListSearch {...props} value="" />);

    expect(field).toHaveValue("");
  });

  it("keeps what is being typed while its own earlier search arrives", async () => {
    const { view, field, user } = renderSearch();

    await user.type(field, "acme");
    fireEvent.submit(screen.getByRole("search"));
    await user.type(field, " corp");
    view.rerender(<ListSearch {...props} value="acme" />);

    expect(field).toHaveValue("acme corp");
  });
});
