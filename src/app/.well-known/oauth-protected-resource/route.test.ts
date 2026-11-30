import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/routes";
import { GET } from "./route";

const origin = "https://applicator.example.test";
const supabaseUrl = "https://project.supabase.example.test";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseUrl);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /.well-known/oauth-protected-resource", () => {
  it("names the MCP server and Supabase's Auth as the issuer of its tokens", async () => {
    const response = GET(new Request(new URL(routes.protectedResourceMetadata, origin)));

    expect(await response.json()).toMatchObject({
      resource: `${origin}${routes.apiMcp}`,
      authorization_servers: [`${supabaseUrl}/auth/v1`],
      bearer_methods_supported: ["header"],
    });
  });
});
