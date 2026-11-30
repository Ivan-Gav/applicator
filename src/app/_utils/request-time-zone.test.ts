import { cookies } from "next/headers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_TIME_ZONE, TIME_ZONE_COOKIE } from "@/lib/time-zone";
import { readRequestTimeZone } from "./request-time-zone";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

function mockCookies(jar: Record<string, string>) {
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("readRequestTimeZone", () => {
  it("is the zone the browser reported", async () => {
    mockCookies({ [TIME_ZONE_COOKIE]: "Europe/Berlin" });

    await expect(readRequestTimeZone()).resolves.toBe("Europe/Berlin");
  });

  it("is UTC before the browser has reported one", async () => {
    mockCookies({});

    await expect(readRequestTimeZone()).resolves.toBe(FALLBACK_TIME_ZONE);
  });

  it("is UTC when the cookie names no real zone", async () => {
    mockCookies({ [TIME_ZONE_COOKIE]: "Mars/Olympus" });

    await expect(readRequestTimeZone()).resolves.toBe(FALLBACK_TIME_ZONE);
  });
});
