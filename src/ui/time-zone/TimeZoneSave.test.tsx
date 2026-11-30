import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeZoneSave } from "./TimeZoneSave";

function mockBrowserZone(timeZone: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone,
  } as Intl.ResolvedDateTimeFormatOptions);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TimeZoneSave", () => {
  it("saves the browser's zone on an account that has none", () => {
    mockBrowserZone("Europe/Berlin");
    const mockSave = vi.fn().mockResolvedValue(undefined);

    render(<TimeZoneSave savedTimeZone={null} save={mockSave} />);

    expect(mockSave).toHaveBeenCalledExactlyOnceWith("Europe/Berlin");
  });

  it("replaces the saved zone after the browser has moved", () => {
    mockBrowserZone("Asia/Tokyo");
    const mockSave = vi.fn().mockResolvedValue(undefined);

    render(<TimeZoneSave savedTimeZone="Europe/Berlin" save={mockSave} />);

    expect(mockSave).toHaveBeenCalledExactlyOnceWith("Asia/Tokyo");
  });

  it("saves nothing when the account already has the browser's zone", () => {
    mockBrowserZone("Europe/Berlin");
    const mockSave = vi.fn();

    render(<TimeZoneSave savedTimeZone="Europe/Berlin" save={mockSave} />);

    expect(mockSave).not.toHaveBeenCalled();
  });
});
