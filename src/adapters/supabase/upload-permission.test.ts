import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentDetails } from "@/domain/document/model";
import { AuthenticationStatus } from "@/domain/user/model";
import { supabaseErrorCode } from "./auth.constants";
import type { Tables } from "./database.types";
import {
  FAKE_ANON_KEY,
  FAKE_SUPABASE_URL,
  supabaseUser,
  USER_ENDPOINT,
} from "./proxy-session.fixtures";
import { DOCUMENTS_BUCKET } from "./storage.constants";
import { issueUploadPermission, redeemUploadPermission } from "./upload-permission";

const ACCESS_TOKEN = buildAccessToken(60 * 60);
const TABLE_ENDPOINT = `${FAKE_SUPABASE_URL}/rest/v1/upload_permission`;
const REDEEM_ENDPOINT = `${FAKE_SUPABASE_URL}/rest/v1/rpc/redeem_upload_permission`;
const FILES_ENDPOINT = `${FAKE_SUPABASE_URL}/storage/v1/object/${DOCUMENTS_BUCKET}/*`;
const LIFETIME_MS = 10 * 60 * 1000;

// A JWT as far as it is read here: Supabase, faked below, is what verifies it.
function buildAccessToken(secondsLeft: number): string {
  const claims = { exp: Math.floor(Date.now() / 1000) + secondsLeft };
  return `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature`;
}

const letter: DocumentDetails = { type: "cover_letter", title: "Letter, Initech", language: "en" };

type PermissionRow = Tables<"upload_permission">;

let now: number;
// Stands in for the table and redeem_upload_permission, which pgTAP tests.
let rows: PermissionRow[];
let authorizations: (string | null)[];

const server = setupServer(
  http.delete(TABLE_ENDPOINT, ({ request }) => {
    const before = new URL(request.url).searchParams.get("expires_at")?.replace("lt.", "") ?? "";
    rows = rows.filter((row) => row.expires_at >= before);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(TABLE_ENDPOINT, async ({ request }) => {
    authorizations.push(request.headers.get("authorization"));
    const inserted = (await request.json()) as Omit<PermissionRow, "expires_at">;
    const row = { ...inserted, expires_at: new Date(now + LIFETIME_MS).toISOString() };
    rows.push(row);
    return HttpResponse.json({ expires_at: row.expires_at }, { status: 201 });
  }),
  http.post(REDEEM_ENDPOINT, async ({ request }) => {
    const args = (await request.json()) as Record<string, string>;
    const found = rows.filter(
      (row) => row.token_hash === args.p_token_hash && Date.parse(row.expires_at) > now,
    );
    rows = rows.filter((row) => !found.includes(row));
    return HttpResponse.json(found);
  }),
  http.get(USER_ENDPOINT, () => HttpResponse.json(supabaseUser)),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  now = Date.now();
  rows = [];
  authorizations = [];
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", FAKE_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", FAKE_ANON_KEY);
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

const refused = { status: AuthenticationStatus.SignedOut };

describe("issueUploadPermission", () => {
  it("stores the permission as its user, keeping neither token readable", async () => {
    const { token, expiresAt } = await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);

    expect(authorizations).toEqual([`Bearer ${ACCESS_TOKEN}`]);
    expect(expiresAt).toEqual(new Date(now + LIFETIME_MS));
    expect(rows).toEqual([
      expect.objectContaining({
        user_id: supabaseUser.id,
        document_type: "cover_letter",
        document_title: "Letter, Initech",
        document_language: "en",
      }),
    ]);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(ACCESS_TOKEN);
  });

  it("expires with the access token when that is earlier", async () => {
    const { expiresAt } = await issueUploadPermission(
      buildAccessToken(60),
      supabaseUser.id,
      letter,
    );

    expect(expiresAt.getTime()).toBeLessThanOrEqual(now + 60_000);
  });

  it("clears away permissions that expired unused", async () => {
    await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);
    rows[0]!.expires_at = new Date(now - 1000).toISOString();

    await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);

    expect(rows).toHaveLength(1);
    expect(Date.parse(rows[0]!.expires_at)).toBeGreaterThan(now);
  });
});

describe("redeemUploadPermission", () => {
  it("allows the described document, acting with the access token it was issued under", async () => {
    const { token } = await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);
    let storedWith: string | null = null;
    server.use(
      http.post(FILES_ENDPOINT, ({ request }) => {
        storedWith = request.headers.get("authorization");
        return HttpResponse.json({ Key: "ignored" });
      }),
    );

    const session = await redeemUploadPermission(token);

    expect(session).toMatchObject({
      status: AuthenticationStatus.SignedIn,
      userId: supabaseUser.id,
      details: letter,
    });
    if (session.status !== AuthenticationStatus.SignedIn) {
      throw new Error("expected the permission to be granted");
    }
    await session.storage.save(session.userId, new Blob(["%PDF-"]), "application/pdf");
    expect(storedWith).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  it("refuses a token used a second time", async () => {
    const { token } = await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);
    await redeemUploadPermission(token);

    expect(await redeemUploadPermission(token)).toEqual(refused);
  });

  it("refuses an expired token", async () => {
    const { token } = await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);
    now += LIFETIME_MS;

    expect(await redeemUploadPermission(token)).toEqual(refused);
  });

  it.each([
    ["does not answer", () => HttpResponse.error()],
    ["answers that it is down", () => HttpResponse.json({ message: "down" }, { status: 503 })],
  ])("is unavailable, not refused, when Supabase %s", async (_case, respond) => {
    server.use(http.post(REDEEM_ENDPOINT, respond));

    expect(await redeemUploadPermission("the-token")).toEqual({
      status: AuthenticationStatus.Unavailable,
    });
  });

  it("refuses a token nobody was given", async () => {
    expect(await redeemUploadPermission("made-up")).toEqual(refused);
  });

  it("refuses a token whose permission belongs to someone else than its session", async () => {
    const { token } = await issueUploadPermission(
      ACCESS_TOKEN,
      "00000000-0000-4000-8000-00000000000b",
      letter,
    );

    expect(await redeemUploadPermission(token)).toEqual(refused);
  });

  it("refuses a token once the session it was issued in has ended", async () => {
    const { token } = await issueUploadPermission(ACCESS_TOKEN, supabaseUser.id, letter);
    server.use(
      http.get(USER_ENDPOINT, () =>
        HttpResponse.json({ code: 403, error_code: supabaseErrorCode.badJwt }, { status: 403 }),
      ),
    );

    expect(await redeemUploadPermission(token)).toEqual(refused);
  });
});
