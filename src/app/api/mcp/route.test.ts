import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveBearerSession } from "@/adapters/supabase/bearer-session";
import { issueUploadPermission } from "@/adapters/supabase/upload-permission";
import { routes } from "@/app/routes";
import { createApplicationSchema } from "@/domain/application/schema";
import { AuthenticationStatus, type User } from "@/domain/user/model";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { InMemoryDocumentStorage } from "@/test/in-memory-document.storage";
import { ToolName } from "./_utils/tracker-server";
import { POST } from "./route";

vi.mock("@/adapters/supabase/bearer-session", () => ({ resolveBearerSession: vi.fn() }));
vi.mock("@/adapters/supabase/upload-permission", () => ({ issueUploadPermission: vi.fn() }));

const ORIGIN = "https://applicator.example.test";
const METADATA_URL = `${ORIGIN}${routes.protectedResourceMetadata}`;

const owner: User = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  isReadOnly: false,
  timeZone: null,
};

let applications: InMemoryApplicationRepository;

function mockSignedInAs(user: User) {
  const documents = new InMemoryDocumentRepository();
  applications = new InMemoryApplicationRepository(undefined, (userId, versionId) =>
    documents.findVersion(userId, versionId),
  );
  vi.mocked(resolveBearerSession).mockResolvedValue({
    status: AuthenticationStatus.SignedIn,
    user,
    applications,
    documents,
    storage: new InMemoryDocumentStorage(),
  });
}

beforeEach(() => mockSignedInAs(owner));

afterEach(() => {
  vi.clearAllMocks();
});

function postRpc(body: unknown, authorization: string | null = "Bearer the-token") {
  return POST(
    new Request(new URL(routes.apiMcp, ORIGIN), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(authorization === null ? {} : { authorization }),
      },
      body: JSON.stringify(body),
    }),
  );
}

const listTools = { jsonrpc: "2.0", id: 1, method: "tools/list" };

function buildToolCall(name: string, args: Record<string, unknown> = {}) {
  return { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } };
}

async function readToolResult(response: Response): Promise<unknown> {
  const { result } = (await response.json()) as { result: { content: { text: string }[] } };
  return JSON.parse(result.content[0]?.text ?? "null") as unknown;
}

describe("POST /api/mcp", () => {
  it("tells a caller without a token where to learn how to get one", async () => {
    const response = await postRpc(listTools, null);

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${METADATA_URL}"`,
    );
    expect(resolveBearerSession).not.toHaveBeenCalled();
  });

  it("refuses a token Supabase does not vouch for", async () => {
    vi.mocked(resolveBearerSession).mockResolvedValue({ status: AuthenticationStatus.SignedOut });

    const response = await postRpc(listTools, "Bearer expired");

    expect(resolveBearerSession).toHaveBeenCalledWith("expired");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${METADATA_URL}", error="invalid_token"`,
    );
  });

  it("asks to come back later when Supabase cannot be reached", async () => {
    vi.mocked(resolveBearerSession).mockResolvedValue({ status: AuthenticationStatus.Unavailable });

    expect((await postRpc(listTools)).status).toBe(503);
  });

  it("answers with JSON, keeping no session", async () => {
    const response = await postRpc(listTools);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(response.headers.get("mcp-session-id")).toBeNull();
    const { result } = (await response.json()) as { result: { tools: { name: string }[] } };
    expect(result.tools.map(({ name }) => name)).toContain(ToolName.CreateApplication);
  });

  it("acts on the token's user only", async () => {
    await applications.create(
      owner.id,
      createApplicationSchema.parse({ companyName: "Initech", positionTitle: "SRE" }),
    );
    await applications.create(
      "00000000-0000-4000-8000-00000000000b",
      createApplicationSchema.parse({ companyName: "Hooli", positionTitle: "SRE" }),
    );

    const listed = await readToolResult(await postRpc(buildToolCall(ToolName.ListApplications)));

    expect(listed).toMatchObject({
      total: 1,
      applications: [{ application: { companyName: "Initech" } }],
    });
  });

  it("issues an upload permission under the caller's token, for an address of this app", async () => {
    vi.mocked(issueUploadPermission).mockResolvedValue({
      token: "upload-token",
      expiresAt: new Date("2026-09-01T12:10:00Z"),
    });

    const permission = await readToolResult(
      await postRpc(
        buildToolCall(ToolName.RequestDocumentUpload, { type: "cover_letter", title: "Letter" }),
      ),
    );

    expect(issueUploadPermission).toHaveBeenCalledWith("the-token", owner.id, {
      type: "cover_letter",
      title: "Letter",
      language: null,
    });
    expect(permission).toEqual({
      url: `${ORIGIN}${routes.apiDocumentFiles}`,
      token: "upload-token",
      expiresAt: "2026-09-01T12:10:00.000Z",
    });
  });

  it("reads days in the zone saved on the account", async () => {
    mockSignedInAs({ ...owner, timeZone: "Pacific/Kiritimati" });

    await postRpc(
      buildToolCall(ToolName.CreateApplication, {
        application: { companyName: "Initech", positionTitle: "SRE", appliedAt: "2026-09-01" },
      }),
    );

    const [created] = await applications.listActive(owner.id);
    expect(created?.appliedAt).toEqual(new Date("2026-08-31T10:00:00.000Z"));
  });

  it("reads days in UTC while the account has no zone", async () => {
    await postRpc(
      buildToolCall(ToolName.CreateApplication, {
        application: { companyName: "Initech", positionTitle: "SRE", appliedAt: "2026-09-01" },
      }),
    );

    const [created] = await applications.listActive(owner.id);
    expect(created?.appliedAt).toEqual(new Date("2026-09-01T00:00:00.000Z"));
  });
});
