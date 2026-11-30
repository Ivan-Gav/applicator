import { setupServer } from "msw/node";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  buildRequest,
  buildRequestWithSession,
  tokenRefresh,
} from "@/adapters/supabase/proxy-session.fixtures";
import { REQUESTED_PATH_HEADER, routes, SIGN_IN_REASON_HEADER } from "@/app/routes";
import { SignInFailureReason } from "@/domain/user/model";
import { proxy } from "./proxy";

// How NextResponse.next({ request }) hands the rewritten request headers to
// the route: each one mirrored under this prefix on the proxy's response.
function readForwardedRequestHeader(response: NextResponse, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

const server = setupServer();
const doNothing = () => {};

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", FAKE_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", FAKE_ANON_KEY);
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

describe("proxy", () => {
  it("passes a request without a session on instead of redirecting it", async () => {
    const response = await proxy(buildRequest());

    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("tells requireUser() that the session expired", async () => {
    server.use(tokenRefresh.isRejected(doNothing));

    const response = await proxy(buildRequestWithSession(-60));

    expect(response.headers.get("location")).toBeNull();
    expect(readForwardedRequestHeader(response, SIGN_IN_REASON_HEADER)).toBe(
      SignInFailureReason.SessionExpired,
    );
  });

  it("drops a sign-in reason sent by the client", async () => {
    const response = await proxy(
      buildRequest({}, { [SIGN_IN_REASON_HEADER]: SignInFailureReason.SessionExpired }),
    );

    expect(readForwardedRequestHeader(response, SIGN_IN_REASON_HEADER)).toBeNull();
  });

  it("gives no reason for a live session", async () => {
    const response = await proxy(
      buildRequestWithSession(3600, {
        [SIGN_IN_REASON_HEADER]: SignInFailureReason.SessionExpired,
      }),
    );

    expect(readForwardedRequestHeader(response, SIGN_IN_REASON_HEADER)).toBeNull();
  });

  it("tells the routes which path was requested, query included", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/applications?status=offer&sort=date"),
    );

    expect(readForwardedRequestHeader(response, REQUESTED_PATH_HEADER)).toBe(
      "/applications?status=offer&sort=date",
    );
  });

  it("overwrites a requested path sent by the client", async () => {
    const response = await proxy(buildRequest({}, { [REQUESTED_PATH_HEADER]: "//evil.com" }));

    expect(readForwardedRequestHeader(response, REQUESTED_PATH_HEADER)).toBe(routes.applications);
  });
});
