import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { requireUser } from "@/app/auth/_utils/require-user";
import { routes, buildSignInPath, SOURCE_SEARCH_PARAM } from "@/app/routes";
import { createApplicationSchema } from "@/domain/application/schema";
import { knownSources } from "@/domain/source/known-sources";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import { GET } from "./route";

vi.mock("@/adapters/supabase/application.repository", () => ({
  createApplicationRepositoryForRequest: vi.fn(),
}));
vi.mock("@/app/auth/_utils/require-user", () => ({ requireUser: vi.fn() }));

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  isReadOnly: false,
  timeZone: null,
};
const OTHER_USER = "00000000-0000-4000-8000-00000000000b";

let repository: InMemoryApplicationRepository;

beforeEach(() => {
  repository = new InMemoryApplicationRepository();
  vi.mocked(createApplicationRepositoryForRequest).mockResolvedValue(repository);
  vi.mocked(requireUser).mockResolvedValue(sessionUser);
});

afterEach(() => {
  vi.clearAllMocks();
});

function seedSource(userId: string, source: string) {
  return repository.create(
    userId,
    createApplicationSchema.parse({ companyName: "Acme", positionTitle: "Engineer", source }),
  );
}

async function requestSources(query: string): Promise<string[]> {
  const url = new URL(routes.apiSources, "http://localhost:3000");
  url.searchParams.set(SOURCE_SEARCH_PARAM, query);
  const response = await GET(new NextRequest(url));
  expect(response.status).toBe(200);
  return (await response.json()) as string[];
}

describe("GET /api/sources", () => {
  it("answers with the known sources matching the search, in the spelling they are known by", async () => {
    await expect(requestSources("linked in")).resolves.toEqual(["LinkedIn"]);
  });

  it("answers a blank search with every known source, in the list's order", async () => {
    await seedSource(sessionUser.id, "Berlin Tech Meetup");

    await expect(requestSources("")).resolves.toEqual(knownSources);
  });

  it("adds the sources the user already used, and no one else's", async () => {
    await seedSource(sessionUser.id, "Berlin Tech Meetup");
    await seedSource(OTHER_USER, "Berlin Startup Jobs");

    await expect(requestSources("berlin")).resolves.toEqual(["Berlin Tech Meetup"]);
  });

  it("searches nothing without a session", async () => {
    // requireUser() ends the request with a redirect, which Next.js delivers as a throw.
    const redirected = new Error(`redirected to ${buildSignInPath()}`);
    vi.mocked(requireUser).mockRejectedValue(redirected);

    await expect(requestSources("LinkedIn")).rejects.toBe(redirected);
    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});
