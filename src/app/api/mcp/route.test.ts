import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bearerSession } from "@/adapters/supabase/bearer-session";
import { routes } from "@/app/routes";
import { createApplicationSchema } from "@/domain/application/schema";
import { AuthenticationStatus, type User } from "@/domain/user/model";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { ToolName } from "./_utils/tracker-server";
import { POST } from "./route";

vi.mock("@/adapters/supabase/bearer-session", () => ({ bearerSession: vi.fn() }));

const origin = "https://applicator.example.test";
const metadataUrl = `${origin}${routes.protectedResourceMetadata}`;

const owner: User = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  readOnly: false,
  timeZone: null,
};

let applications: InMemoryApplicationRepository;

function signedInAs(user: User) {
  const documents = new InMemoryDocumentRepository();
  applications = new InMemoryApplicationRepository(undefined, (userId, versionId) =>
    documents.findVersion(userId, versionId),
  );
  vi.mocked(bearerSession).mockResolvedValue({
    status: AuthenticationStatus.SignedIn,
    user,
    applications,
    documents,
  });
}

beforeEach(() => signedInAs(owner));

afterEach(() => {
  vi.clearAllMocks();
});

function rpc(body: unknown, authorization: string | null = "Bearer the-token") {
  return POST(
    new Request(new URL(routes.apiMcp, origin), {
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

function callTool(name: string, args: Record<string, unknown> = {}) {
  return { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } };
}

async function toolResult(response: Response): Promise<unknown> {
  const { result } = (await response.json()) as { result: { content: { text: string }[] } };
  return JSON.parse(result.content[0]?.text ?? "null") as unknown;
}

describe("POST /api/mcp", () => {
  it("tells a caller without a token where to learn how to get one", async () => {
    const response = await rpc(listTools, null);

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${metadataUrl}"`,
    );
    expect(bearerSession).not.toHaveBeenCalled();
  });

  it("refuses a token Supabase does not vouch for", async () => {
    vi.mocked(bearerSession).mockResolvedValue({ status: AuthenticationStatus.SignedOut });

    const response = await rpc(listTools, "Bearer expired");

    expect(bearerSession).toHaveBeenCalledWith("expired");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${metadataUrl}", error="invalid_token"`,
    );
  });

  it("asks to come back later when Supabase cannot be reached", async () => {
    vi.mocked(bearerSession).mockResolvedValue({ status: AuthenticationStatus.Unavailable });

    expect((await rpc(listTools)).status).toBe(503);
  });

  it("answers with JSON, keeping no session", async () => {
    const response = await rpc(listTools);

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

    const listed = await toolResult(await rpc(callTool(ToolName.ListApplications)));

    expect(listed).toHaveLength(1);
    expect(listed).toMatchObject([{ application: { companyName: "Initech" } }]);
  });

  it("reads days in the zone saved on the account", async () => {
    signedInAs({ ...owner, timeZone: "Pacific/Kiritimati" });

    await rpc(
      callTool(ToolName.CreateApplication, {
        application: { companyName: "Initech", positionTitle: "SRE", appliedAt: "2026-09-01" },
      }),
    );

    const [created] = await applications.listActive(owner.id);
    expect(created?.appliedAt).toEqual(new Date("2026-08-31T10:00:00.000Z"));
  });

  it("reads days in UTC while the account has no zone", async () => {
    await rpc(
      callTool(ToolName.CreateApplication, {
        application: { companyName: "Initech", positionTitle: "SRE", appliedAt: "2026-09-01" },
      }),
    );

    const [created] = await applications.listActive(owner.id);
    expect(created?.appliedAt).toEqual(new Date("2026-09-01T00:00:00.000Z"));
  });
});
