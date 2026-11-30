import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeZoneSave } from "./TimeZoneSave";

function browserZoneIs(timeZone: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone,
  } as Intl.ResolvedDateTimeFormatOptions);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TimeZoneSave", () => {
  it("saves the browser's zone on an account that has none", () => {
    browserZoneIs("Europe/Berlin");
    const save = vi.fn().mockResolvedValue(undefined);

    render(<TimeZoneSave saved={null} save={save} />);

    expect(save).toHaveBeenCalledExactlyOnceWith("Europe/Berlin");
  });

  it("replaces the saved zone after the browser has moved", () => {
    browserZoneIs("Asia/Tokyo");
    const save = vi.fn().mockResolvedValue(undefined);

    render(<TimeZoneSave saved="Europe/Berlin" save={save} />);

    expect(save).toHaveBeenCalledExactlyOnceWith("Asia/Tokyo");
  });

  it("saves nothing when the account already has the browser's zone", () => {
    browserZoneIs("Europe/Berlin");
    const save = vi.fn();

    render(<TimeZoneSave saved="Europe/Berlin" save={save} />);

    expect(save).not.toHaveBeenCalled();
  });
});
