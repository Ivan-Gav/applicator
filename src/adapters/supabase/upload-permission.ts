import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  type DocumentDetails,
  documentLanguages,
  documentTypes,
  type UploadPermission,
} from "@/domain/document/model";
import type { UploadDestination } from "@/domain/document/upload";
import { AuthenticationStatus } from "@/domain/user/model";
import { createBearerClient, resolveBearerSession } from "./bearer-session";
import type { Database, Tables } from "./database.types";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";
import { toOneOf } from "./to-one-of";
import { toStorageError } from "./to-storage-error";
import { createUploadToken, hashUploadToken, openText, sealText } from "./upload-token";

// 0: the request got no answer. The others: the gateway could not reach the database API.
const unavailableStatuses: readonly number[] = [0, 502, 503, 504];

const accessTokenClaimsSchema = z.object({ exp: z.number() });

/** When the access token, a JWT verified before, expires. */
function readAccessTokenExpiry(accessToken: string): Date {
  const payload = Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8");
  const { exp } = accessTokenClaimsSchema.parse(JSON.parse(payload));
  return new Date(exp * 1000);
}

function getEarlier(a: Date, b: Date): Date {
  return a < b ? a : b;
}

/** What a request carrying an upload token may do: create the one document described. */
export type UploadSession =
  | ({
      status: typeof AuthenticationStatus.SignedIn;
      userId: string;
      details: DocumentDetails;
    } & UploadDestination)
  // Unknown, used, expired, or issued in a session that has ended since.
  | { status: typeof AuthenticationStatus.SignedOut }
  | { status: typeof AuthenticationStatus.Unavailable };

/**
 * Stores a permission to upload one new document as `details` describe it, for
 * the user `accessToken` belongs to. It expires when the database says or with
 * the access token, whichever is earlier. Their expired permissions are deleted
 * on the way.
 */
export async function issueUploadPermission(
  accessToken: string,
  userId: string,
  details: DocumentDetails,
): Promise<UploadPermission> {
  const client = createBearerClient(accessToken);
  const { error: cleanupError } = await client
    .from("upload_permission")
    .delete()
    .eq("user_id", userId)
    .lt("expires_at", new Date().toISOString());
  if (cleanupError) {
    throw toStorageError("expired upload permissions delete", cleanupError);
  }

  const token = createUploadToken();
  const { data, error } = await client
    .from("upload_permission")
    .insert({
      token_hash: hashUploadToken(token),
      user_id: userId,
      sealed_access_token: sealText(accessToken, token),
      document_type: details.type,
      document_title: details.title,
      document_language: details.language,
    })
    .select("expires_at")
    .single();
  if (error) {
    throw toStorageError("upload permission insert", error);
  }
  return {
    token,
    expiresAt: getEarlier(new Date(data.expires_at), readAccessTokenExpiry(accessToken)),
  };
}

function toDetails(row: Tables<"upload_permission">): DocumentDetails {
  return {
    type: toOneOf(documentTypes, row.document_type, "upload_permission.document_type"),
    title: row.document_title,
    language:
      row.document_language === null
        ? null
        : toOneOf(documentLanguages, row.document_language, "upload_permission.document_language"),
  };
}

/**
 * Uses up the permission `uploadToken` stands for, whatever comes of it, and
 * resolves with what it allows. The upload acts with the access token the
 * permission was issued under, so RLS applies.
 */
export async function redeemUploadPermission(uploadToken: string): Promise<UploadSession> {
  const anonymousClient = createClient<Database>(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error, status } = await anonymousClient.rpc("redeem_upload_permission", {
    p_token_hash: hashUploadToken(uploadToken),
  });
  if (error && unavailableStatuses.includes(status)) {
    return { status: AuthenticationStatus.Unavailable };
  }
  if (error) {
    throw toStorageError("upload permission redeem", error);
  }
  const [permission] = data;
  if (permission === undefined) {
    return { status: AuthenticationStatus.SignedOut };
  }

  const session = await resolveBearerSession(openText(permission.sealed_access_token, uploadToken));
  if (session.status !== AuthenticationStatus.SignedIn) {
    return session;
  }
  if (session.user.id !== permission.user_id) {
    return { status: AuthenticationStatus.SignedOut };
  }
  return {
    status: AuthenticationStatus.SignedIn,
    userId: session.user.id,
    details: toDetails(permission),
    documents: session.documents,
    storage: session.storage,
  };
}
