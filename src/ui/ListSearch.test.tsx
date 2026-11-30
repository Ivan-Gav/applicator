import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/ui/messages";
import { ListSearch, type ListSearchProps } from "./ListSearch";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockReplace = vi.fn();
const t = messages.applications.search;
const props: ListSearchProps = {
  label: t.label,
  placeholder: t.placeholder,
  action: "/list",
  name: "q",
  value: "",
  hiddenFields: [
    ["status", "applied"],
    ["sort", "company"],
  ],
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(useRouter).mockReturnValue({ replace: mockReplace } as unknown as ReturnType<
    typeof useRouter
  >);
});

afterEach(() => {
  vi.useRealTimers();
  mockReplace.mockReset();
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
