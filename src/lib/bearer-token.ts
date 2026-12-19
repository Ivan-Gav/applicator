const bearerPattern = /^Bearer\s+(\S+)$/i;

/** The bearer token of the request's Authorization header, or null when it carries none. */
export function readBearerToken(request: Request): string | null {
  return bearerPattern.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}
