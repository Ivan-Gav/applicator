import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/routes";
import { GET } from "./route";

const ORIGIN = "https://applicator.example.test";
const SUPABASE_URL = "https://project.supabase.example.test";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /.well-known/oauth-protected-resource", () => {
  it("names the MCP server and Supabase's Auth as the issuer of its tokens", async () => {
    const response = GET(new Request(new URL(routes.protectedResourceMetadata, ORIGIN)));

    expect(await response.json()).toMatchObject({
      resource: `${ORIGIN}${routes.apiMcp}`,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ["header"],
    });
  });
});
