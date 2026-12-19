import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { resolveBearerSession } from "@/adapters/supabase/bearer-session";
import { issueUploadPermission } from "@/adapters/supabase/upload-permission";
import { routes } from "@/app/routes";
import { AuthenticationStatus } from "@/domain/user/model";
import { readBearerToken } from "@/lib/bearer-token";
import { FALLBACK_TIME_ZONE } from "@/lib/time-zone";
import { createTrackerServer } from "./_utils/tracker-server";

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
  const token = readBearerToken(request);
  if (token === null) {
    return respondUnauthorized(request);
  }
  const session = await resolveBearerSession(token);
  if (session.status === AuthenticationStatus.SignedOut) {
    return respondUnauthorized(request, "invalid_token");
  }
  if (session.status === AuthenticationStatus.Unavailable) {
    return new Response(null, { status: 503 });
  }

  const userId = session.user.id;
  const server = createTrackerServer({
    userId,
    timeZone: session.user.timeZone ?? FALLBACK_TIME_ZONE,
    applications: session.applications,
    documents: session.documents,
    uploadUrl: new URL(routes.apiDocumentFiles, request.url).href,
    issueUploadPermission: (details) => issueUploadPermission(token, userId, details),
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
