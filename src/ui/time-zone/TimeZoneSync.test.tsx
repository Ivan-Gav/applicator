import { render } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIME_ZONE_COOKIE } from "@/lib/time-zone";
import { TimeZoneSync } from "./TimeZoneSync";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockRefresh = vi.fn();

function mockBrowserZone(timeZone: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone,
  } as Intl.ResolvedDateTimeFormatOptions);
}

function readZoneCookie(): string | undefined {
  return document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(`${TIME_ZONE_COOKIE}=`))
    ?.slice(TIME_ZONE_COOKIE.length + 1);
}

beforeEach(() => {
  vi.mocked(useRouter).mockReturnValue({ refresh: mockRefresh } as unknown as ReturnType<
    typeof useRouter
  >);
});

afterEach(() => {
  document.cookie = `${TIME_ZONE_COOKIE}=; path=/; max-age=0`;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("TimeZoneSync", () => {
  it("reports the browser's zone and renders the page again", () => {
    mockBrowserZone("America/New_York");

    render(<TimeZoneSync />);

    expect(decodeURIComponent(readZoneCookie() ?? "")).toBe("America/New_York");
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("does nothing when the server already knows the zone", () => {
    mockBrowserZone("Europe/Berlin");
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent("Europe/Berlin")}; path=/`;

    render(<TimeZoneSync />);

    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("replaces the zone after the browser has moved", () => {
    mockBrowserZone("Asia/Tokyo");
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent("Europe/Berlin")}; path=/`;

    render(<TimeZoneSync />);

    expect(decodeURIComponent(readZoneCookie() ?? "")).toBe("Asia/Tokyo");
    expect(mockRefresh).toHaveBeenCalledOnce();
  });
});
