import { getAuthorizationServerUrl } from "@/adapters/supabase/bearer-session";
import { routes } from "@/app/routes";
import { messages } from "@/ui/messages";

/**
 * RFC 9728 metadata for the MCP server: Supabase's OAuth server issues its
 * tokens. Public, as the standard requires: it names no user and grants nothing.
 */
export function GET(request: Request) {
  return Response.json({
    resource: new URL(routes.apiMcp, request.url).href,
    authorization_servers: [getAuthorizationServerUrl()],
    bearer_methods_supported: ["header"],
    resource_name: messages.app.name,
  });
}
