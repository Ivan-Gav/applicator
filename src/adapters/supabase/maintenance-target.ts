const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);
const HOSTED_DOMAIN_SUFFIX = ".supabase.co";

/**
 * The Supabase project a maintenance run acts on. A hosted project is named
 * by its reference, or by its host when the URL is not a supabase.co one.
 */
export type MaintenanceTarget =
  | { url: string; isLocal: true }
  | { url: string; isLocal: false; projectReference: string };

export function readMaintenanceTarget(supabaseUrl: string): MaintenanceTarget {
  const { hostname } = new URL(supabaseUrl);
  if (LOCAL_HOSTNAMES.has(hostname)) {
    return { url: supabaseUrl, isLocal: true };
  }
  const projectReference = hostname.endsWith(HOSTED_DOMAIN_SUFFIX)
    ? hostname.slice(0, -HOSTED_DOMAIN_SUFFIX.length)
    : hostname;
  return { url: supabaseUrl, isLocal: false, projectReference };
}
