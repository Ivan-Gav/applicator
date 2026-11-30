import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { resolveBearerSession } from "@/adapters/supabase/bearer-session";
import { routes } from "@/app/routes";
import { AuthenticationStatus } from "@/domain/user/model";
import { FALLBACK_TIME_ZONE } from "@/lib/time-zone";
import { createTrackerServer } from "./_utils/tracker-server";

const bearerPattern = /^Bearer\s+(\S+)$/i;

// RFC 6750 and RFC 9728: the challenge tells the client where to learn how to get a token.
function respondUnauthorized(request: Request, error?: string): Response {
  const metadata = new URL(routes.protectedResourceMetadata, request.url).href;
  const challenge = [`resource_metadata="${metadata}"`, ...(error ? [`error="${error}"`] : [])];
  return new Response(null, {
    status: 401,
    headers: { "WWW-Authenticate": `Bearer ${challenge.join(", ")}` },
  });
}

/**
 * The tracker's MCP server over Streamable HTTP, for an assistant holding an
 * access token from the OAuth server. Keeps no session between requests and
 * answers each with JSON, never a stream; GET and DELETE, which only a
 * session needs, are not offered.
 */
export async function POST(request: Request) {
  // Not requireUser(): the caller is a program with a token, not a browser
  // with cookies, and is told how to sign in rather than redirected.
  const token = bearerPattern.exec(request.headers.get("authorization") ?? "")?.[1];
  if (token === undefined) {
    return respondUnauthorized(request);
  }
  const session = await resolveBearerSession(token);
  if (session.status === AuthenticationStatus.SignedOut) {
    return respondUnauthorized(request, "invalid_token");
  }
  if (session.status === AuthenticationStatus.Unavailable) {
    return new Response(null, { status: 503 });
  }

  const server = createTrackerServer({
    userId: session.user.id,
    timeZone: session.user.timeZone ?? FALLBACK_TIME_ZONE,
    applications: session.applications,
    documents: session.documents,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
