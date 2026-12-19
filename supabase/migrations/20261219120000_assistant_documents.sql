-- What an assistant needs to send documents with an application: attaching one
-- version, and a single-use permission to upload a file over plain HTTP.

-- Attaches a version after those already attached. Security invoker, as the
-- functions of the initial schema. Raises foreign_key_violation (23503) for a
-- version or an application the caller does not own, and unique_violation
-- (23505) when a version of the same document is attached already.
CREATE FUNCTION "public"."attach_document_version"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  -- The lock gives versions attached at the same time different positions.
  perform 1 from public.application
  where id = p_application_id and user_id = p_user_id
  for update;
  if not found then
    raise exception 'the application does not exist'
      using errcode = 'foreign_key_violation';
  end if;

  insert into public.application_document
    (user_id, application_id, document_id, document_version_id, position)
  select p_user_id, p_application_id, version.document_id, version.id,
    (select coalesce(max(attached.position), 0) + 1
     from public.application_document attached
     where attached.application_id = p_application_id)
  from public.document_version version
  where version.id = p_version_id and version.user_id = p_user_id;
  if not found then
    raise exception 'the document version to attach does not exist'
      using errcode = 'foreign_key_violation';
  end if;
end;
$$;

-- A permission to upload one new document, described in advance. Holds no
-- usable secret: the upload token is stored as its hash, and the owner's access
-- token, with which the upload is carried out, encrypted with a key derived
-- from the upload token. There is no update policy.
CREATE TABLE "public"."upload_permission" (
    "token_hash" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "sealed_access_token" "text" NOT NULL,
    -- The document to create; create_document's checks apply once it is.
    "document_type" "text" NOT NULL,
    "document_title" "text" NOT NULL,
    "document_language" "text",
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:10:00'::interval) NOT NULL,
    CONSTRAINT "upload_permission_pkey" PRIMARY KEY ("token_hash"),
    CONSTRAINT "upload_permission_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE
);

CREATE INDEX "upload_permission_user_idx" ON "public"."upload_permission" USING "btree" ("user_id");

ALTER TABLE "public"."upload_permission" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "upload_permission_select" ON "public"."upload_permission" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "upload_permission_insert" ON "public"."upload_permission" FOR INSERT WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "upload_permission_delete" ON "public"."upload_permission" FOR DELETE USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

-- Takes the permission with this hash out of the table and returns it: of two
-- calls only one gets it. No row when there is none or it has expired. Security
-- definer, because the upload request carries no session.
CREATE FUNCTION "public"."redeem_upload_permission"("p_token_hash" "text") RETURNS SETOF "public"."upload_permission"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  delete from public.upload_permission
  where token_hash = p_token_hash and expires_at > now()
  returning *;
$$;

-- Supabase's default privileges may grant the API roles everything new.
REVOKE ALL ON TABLE "public"."upload_permission" FROM "anon", "authenticated";
GRANT SELECT, INSERT, DELETE ON TABLE "public"."upload_permission" TO "authenticated";
GRANT ALL ON TABLE "public"."upload_permission" TO "service_role";

REVOKE ALL ON FUNCTION "public"."attach_document_version"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_id" "uuid") FROM PUBLIC, "anon";
GRANT ALL ON FUNCTION "public"."attach_document_version"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_id" "uuid") TO "authenticated", "service_role";

REVOKE ALL ON FUNCTION "public"."redeem_upload_permission"("p_token_hash" "text") FROM PUBLIC, "authenticated";
GRANT ALL ON FUNCTION "public"."redeem_upload_permission"("p_token_hash" "text") TO "anon", "service_role";
