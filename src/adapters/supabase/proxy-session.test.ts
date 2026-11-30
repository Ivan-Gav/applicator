import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionState } from "@/domain/user/model";
import {
  readAccessToken,
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  buildRequest,
  buildRequestWithSession,
  rotatedTokens,
  SESSION_COOKIE_NAME,
  storedTokens,
  tokenRefresh,
} from "./proxy-session.fixtures";
import { resolveSession } from "./proxy-session";

const server = setupServer();
const mockRefreshCalls = vi.fn();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", FAKE_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", FAKE_ANON_KEY);
});
afterEach(() => {
  server.resetHandlers();
  mockRefreshCalls.mockReset();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
afterAll(() => server.close());

describe("resolveSession", () => {
  it("reports a missing session when there is no session cookie", async () => {
    const result = await resolveSession(buildRequest({ theme: "dark" }));

    expect(result.state).toBe(SessionState.Missing);
    expect(mockRefreshCalls).not.toHaveBeenCalled();
  });

  it("passes a fresh session through without contacting Supabase", async () => {
    server.use(tokenRefresh.succeeds(mockRefreshCalls));

    const result = await resolveSession(buildRequestWithSession(3600));

    expect(result.state).toBe(SessionState.Active);
    expect(mockRefreshCalls).not.toHaveBeenCalled();
    expect(result.forward().cookies.getAll()).toEqual([]);
  });

  it("rotates a session close to expiry exactly once, for the route and the browser", async () => {
    server.use(tokenRefresh.succeeds(mockRefreshCalls));
    const request = buildRequestWithSession(30);

    const result = await resolveSession(request);
    const response = result.forward();

    expect(result.state).toBe(SessionState.Active);
    expect(mockRefreshCalls).toHaveBeenCalledOnce();
    expect(readAccessToken(request.cookies.get(SESSION_COOKIE_NAME)?.value)).toBe(
      rotatedTokens.accessToken,
    );
    expect(readAccessToken(response.cookies.get(SESSION_COOKIE_NAME)?.value)).toBe(
      rotatedTokens.accessToken,
    );
  });

  it("keeps a CDN from caching the response that carries rotated tokens", async () => {
    server.use(tokenRefresh.succeeds(mockRefreshCalls));

    const response = (await resolveSession(buildRequestWithSession(30))).forward();

    expect(response.headers.get("cache-control")).toMatch(/no-store/);
  });

  it("reports an expired session and clears it when Supabase rejects the refresh", async () => {
    server.use(tokenRefresh.isRejected(mockRefreshCalls));
    const request = buildRequestWithSession(-60);

    const result = await resolveSession(request);
    const response = result.forward();

    expect(result.state).toBe(SessionState.Expired);
    expect(mockRefreshCalls).toHaveBeenCalledOnce();
    expect(request.cookies.get(SESSION_COOKIE_NAME)?.value).toBeFalsy();
    expect(response.cookies.get(SESSION_COOKIE_NAME)).toMatchObject({ value: "", maxAge: 0 });
  });

  it("keeps the session untouched when Supabase cannot be reached", async () => {
    // The SDK retries a failed connection with backoff for up to 30 seconds.
    vi.useFakeTimers();
    server.use(tokenRefresh.cannotConnect(mockRefreshCalls));
    const request = buildRequestWithSession(-60);
    const cookieBefore = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    const pending = resolveSession(request);
    await vi.runAllTimersAsync();
    const result = await pending;

    expect(result.state).toBe(SessionState.Unavailable);
    expect(mockRefreshCalls).toHaveBeenCalled();
    expect(request.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(cookieBefore);
    expect(readAccessToken(cookieBefore)).toBe(storedTokens.accessToken);
    expect(result.forward().cookies.getAll()).toEqual([]);
  });
});
