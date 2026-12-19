import { type AuthError, createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { ApplicationRepository } from "@/domain/application/repository";
import type { DocumentRepository } from "@/domain/document/repository";
import type { DocumentStorage } from "@/domain/document/storage";
import { AuthenticationStatus, type User } from "@/domain/user/model";
import { SupabaseApplicationRepository } from "./application.repository";
import { AUTH_BASE_PATH } from "./auth.constants";
import type { Database } from "./database.types";
import { SupabaseDocumentRepository } from "./document.repository";
import { SupabaseDocumentStorage } from "./document.storage";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";
import { toUser } from "./user.mapper";

/** What a request carrying an access token in its Authorization header may do. */
export type BearerSession =
  | {
      status: typeof AuthenticationStatus.SignedIn;
      user: User;
      applications: ApplicationRepository;
      documents: DocumentRepository;
      storage: DocumentStorage;
    }
  | { status: typeof AuthenticationStatus.SignedOut }
  | { status: typeof AuthenticationStatus.Unavailable };

/** A client that queries with `accessToken`, so RLS applies. The token is not verified here. */
export function createBearerClient(accessToken: string) {
  return createClient<Database>(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/**
 * The user an access token belongs to, verified with Supabase, and the
 * repositories and storage acting with that token, so RLS applies. The token is
 * never refreshed: its holder renews it.
 */
export async function resolveBearerSession(accessToken: string): Promise<BearerSession> {
  const client = createBearerClient(accessToken);
  let user;
  let error: AuthError | null;
  try {
    ({
      data: { user },
      error,
    } = await client.auth.getUser(accessToken));
  } catch {
    return { status: AuthenticationStatus.Unavailable };
  }
  if (error) {
    return isAuthRetryableFetchError(error)
      ? { status: AuthenticationStatus.Unavailable }
      : { status: AuthenticationStatus.SignedOut };
  }
  if (!user) {
    return { status: AuthenticationStatus.SignedOut };
  }
  return {
    status: AuthenticationStatus.SignedIn,
    user: toUser(user),
    applications: new SupabaseApplicationRepository(client),
    documents: new SupabaseDocumentRepository(client),
    storage: new SupabaseDocumentStorage(client),
  };
}

/** The issuer of this project's access tokens, as OAuth clients look it up. */
export function getAuthorizationServerUrl(): string {
  return `${getSupabaseUrl().replace(/\/$/, "")}${AUTH_BASE_PATH}`;
}
