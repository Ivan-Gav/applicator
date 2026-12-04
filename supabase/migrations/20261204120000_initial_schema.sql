-- Applicator: the schema.
--
-- Dumped with `supabase db dump` from a database built by the migrations it
-- replaces; the storage section at the end is taken from a dump of the storage
-- schema, which that command leaves out.
--
-- Conventions:
--   * every table carries user_id, which the policies compare with the token's.
--   * enumerations are text + CHECK, not Postgres enum types.
--   * every point in time is timestamptz.
--   * deleting a user cascades to everything they own, except their files.
--   * an account whose token carries app_metadata.read_only = true reads its
--     own rows and files and writes none: each table has a read policy and a
--     write policy, and permissive policies combine with OR.

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

COMMENT ON SCHEMA "public" IS 'standard public schema';

CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";

CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";

-- The functions below that write are security invoker: RLS applies to them as
-- to any other query of the caller.

-- A new document with its first version, in one transaction. Returns the document's id.
CREATE OR REPLACE FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text" DEFAULT NULL::"text", "p_label" "text" DEFAULT NULL::"text") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_document_id uuid;
begin
  insert into public.document (user_id, type, title, language)
  values (p_user_id, p_type, p_title, p_language)
  returning id into v_document_id;

  insert into public.document_version
    (user_id, document_id, storage_key, file_name, media_type, size_bytes, label)
  values
    (p_user_id, v_document_id, p_storage_key, p_file_name, p_media_type, p_size_bytes, p_label);

  return v_document_id;
end;
$$;

ALTER FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text", "p_label" "text") OWNER TO "postgres";

-- Deletes a document with its versions. Returns the storage keys of their
-- files, which storage does not delete with the rows.
CREATE OR REPLACE FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") RETURNS SETOF "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  return query
    delete from public.document_version
    where document_id = p_document_id and user_id = p_user_id
    returning storage_key;

  delete from public.document where id = p_document_id and user_id = p_user_id;
end;
$$;

ALTER FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") OWNER TO "postgres";

-- Journals application.status into status_event, dated by status_changed_at.
-- It records what happened and never refuses a status.
CREATE OR REPLACE FUNCTION "public"."record_status_event"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  insert into public.status_event (user_id, application_id, status, occurred_at)
  values (new.user_id, new.id, new.status, new.status_changed_at);
  return null;
end;
$$;

ALTER FUNCTION "public"."record_status_event"() OWNER TO "postgres";

-- Makes p_version_ids, in their order, the versions attached to the
-- application, in one transaction. Raises foreign_key_violation (23503) for a
-- version or an application the caller does not own, and unique_violation
-- (23505) for two versions of one document.
CREATE OR REPLACE FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_attached integer;
begin
  if not exists (
    select 1 from public.application where id = p_application_id and user_id = p_user_id
  ) then
    raise exception 'the application does not exist'
      using errcode = 'foreign_key_violation';
  end if;

  delete from public.application_document
  where application_id = p_application_id and user_id = p_user_id;

  insert into public.application_document
    (user_id, application_id, document_id, document_version_id, position)
  select p_user_id, p_application_id, version.document_id, version.id, listed.position
  from unnest(p_version_ids) with ordinality as listed (version_id, position)
  join public.document_version version
    on version.id = listed.version_id and version.user_id = p_user_id;

  get diagnostics v_attached = row_count;
  if v_attached <> coalesce(cardinality(p_version_ids), 0) then
    raise exception 'a document version to attach does not exist'
      using errcode = 'foreign_key_violation';
  end if;
end;
$$;

ALTER FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) OWNER TO "postgres";

-- Only the service role can set app_metadata, and it travels in the access
-- token, so the check needs no query.
CREATE OR REPLACE FUNCTION "public"."request_is_read_only"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'read_only')::boolean, false);
$$;

ALTER FUNCTION "public"."request_is_read_only"() OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;

ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";

CREATE TABLE IF NOT EXISTS "public"."application" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "company_name" "text" NOT NULL,
    "position_title" "text" NOT NULL,
    "seniority" "text",
    "city" "text",
    "country" "text",
    "work_mode" "text",
    "channel" "text" DEFAULT 'direct'::"text" NOT NULL,
    "source" "text",
    "source_url" "text",
    "application_url" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "applied_at" timestamp with time zone,
    "last_contact_at" timestamp with time zone,
    -- Each salary is a range: exact figure min = max, "from" min only,
    -- "up to" max only, unknown both null.
    "salary_advertised_min" integer,
    "salary_advertised_max" integer,
    "salary_asked_min" integer,
    "salary_asked_max" integer,
    "salary_estimated_min" integer,
    "salary_estimated_max" integer,
    "salary_currency" character(3) DEFAULT 'EUR'::"bpchar",
    "salary_period" "text" DEFAULT 'year'::"text" NOT NULL,
    "contact_name" "text",
    "contact_role" "text",
    "contact_email" "text",
    "contact_phone" "text",
    "contact_url" "text",
    "notes" "text",
    "archived_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    -- written together with status; the journal copies it as occurred_at
    "status_changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "application_channel_check" CHECK (("channel" = ANY (ARRAY['direct'::"text", 'agency'::"text", 'referral'::"text"]))),
    CONSTRAINT "application_salary_period_check" CHECK (("salary_period" = ANY (ARRAY['year'::"text", 'month'::"text", 'day'::"text", 'hour'::"text"]))),
    CONSTRAINT "application_seniority_check" CHECK (("seniority" = ANY (ARRAY['junior'::"text", 'mid'::"text", 'senior'::"text", 'lead'::"text"]))),
    CONSTRAINT "application_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'applied'::"text", 'screening'::"text", 'assignment'::"text", 'interview'::"text", 'offer'::"text", 'rejected'::"text", 'withdrawn'::"text"]))),
    CONSTRAINT "application_work_mode_check" CHECK (("work_mode" = ANY (ARRAY['on_site'::"text", 'hybrid'::"text", 'remote'::"text"]))),
    CONSTRAINT "salary_advertised_range_valid" CHECK ((("salary_advertised_min" IS NULL) OR ("salary_advertised_max" IS NULL) OR ("salary_advertised_min" <= "salary_advertised_max"))),
    CONSTRAINT "salary_amounts_non_negative" CHECK (((COALESCE("salary_advertised_min", 0) >= 0) AND (COALESCE("salary_advertised_max", 0) >= 0) AND (COALESCE("salary_asked_min", 0) >= 0) AND (COALESCE("salary_asked_max", 0) >= 0) AND (COALESCE("salary_estimated_min", 0) >= 0) AND (COALESCE("salary_estimated_max", 0) >= 0))),
    CONSTRAINT "salary_asked_range_valid" CHECK ((("salary_asked_min" IS NULL) OR ("salary_asked_max" IS NULL) OR ("salary_asked_min" <= "salary_asked_max"))),
    CONSTRAINT "salary_currency_code" CHECK (("salary_currency" ~ '^[A-Z]{3}$'::"text")),
    CONSTRAINT "salary_estimated_range_valid" CHECK ((("salary_estimated_min" IS NULL) OR ("salary_estimated_max" IS NULL) OR ("salary_estimated_min" <= "salary_estimated_max")))
);

ALTER TABLE "public"."application" OWNER TO "postgres";

-- One document attached to one application, naming the version that was
-- sent. Nothing moves a link to a newer version; an attached version cannot be
-- deleted (application_document_version_fk restricts).
CREATE TABLE IF NOT EXISTS "public"."application_document" (
    "user_id" "uuid" NOT NULL,
    "application_id" "uuid" NOT NULL,
    "document_id" "uuid" NOT NULL,
    "document_version_id" "uuid" NOT NULL,
    "position" smallint NOT NULL,
    CONSTRAINT "application_document_position_check" CHECK (("position" > 0))
);

ALTER TABLE "public"."application_document" OWNER TO "postgres";

CREATE TABLE IF NOT EXISTS "public"."document" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "language" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "document_language_check" CHECK (("language" ~ '^[a-z]{2}$'::"text")),
    CONSTRAINT "document_title_check" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 200))),
    CONSTRAINT "document_type_check" CHECK (("type" = ANY (ARRAY['cv'::"text", 'cover_letter'::"text", 'certificate'::"text", 'diploma'::"text", 'reference'::"text", 'portfolio'::"text", 'attachment_set'::"text", 'application_pack'::"text", 'other'::"text"])))
);

ALTER TABLE "public"."document" OWNER TO "postgres";

-- One file of a document. Immutable: there is no update policy. storage_key
-- is an opaque key in the documents bucket whose first segment is the owner's
-- user id, which the storage policies compare.
CREATE TABLE IF NOT EXISTS "public"."document_version" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "document_id" "uuid" NOT NULL,
    "storage_key" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "media_type" "text" NOT NULL,
    "size_bytes" integer NOT NULL,
    "label" "text",
    "uploaded_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "document_version_file_name_check" CHECK ((("char_length"("file_name") >= 1) AND ("char_length"("file_name") <= 255))),
    CONSTRAINT "document_version_label_check" CHECK ((("char_length"("label") >= 1) AND ("char_length"("label") <= 100))),
    CONSTRAINT "document_version_media_type_check" CHECK (("media_type" = ANY (ARRAY['application/pdf'::"text", 'application/msword'::"text", 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::"text", 'application/vnd.oasis.opendocument.text'::"text", 'application/rtf'::"text", 'text/plain'::"text", 'image/png'::"text", 'image/jpeg'::"text", 'image/webp'::"text"]))),
    CONSTRAINT "document_version_size_bytes_check" CHECK ((("size_bytes" >= 1) AND ("size_bytes" <= 4194304)))
);

ALTER TABLE "public"."document_version" OWNER TO "postgres";

CREATE TABLE IF NOT EXISTS "public"."interview" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "application_id" "uuid" NOT NULL,
    "round_number" smallint DEFAULT 1 NOT NULL,
    "kind" "text",
    "format" "text",
    "scheduled_at" timestamp with time zone,
    "timezone" "text",
    "duration_minutes" smallint,
    "participants" "text",
    "notes" "text",
    "outcome" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "interview_format_check" CHECK (("format" = ANY (ARRAY['phone'::"text", 'video'::"text", 'on_site'::"text", 'other'::"text"]))),
    CONSTRAINT "interview_kind_check" CHECK (("kind" = ANY (ARRAY['screening'::"text", 'technical'::"text", 'team'::"text", 'manager'::"text", 'final'::"text", 'other'::"text"]))),
    CONSTRAINT "interview_outcome_check" CHECK (("outcome" = ANY (ARRAY['pending'::"text", 'passed'::"text", 'failed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "interview_round_number_check" CHECK (("round_number" > 0))
);

ALTER TABLE "public"."interview" OWNER TO "postgres";

-- Written only by record_status_event.
CREATE TABLE IF NOT EXISTS "public"."status_event" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "application_id" "uuid" NOT NULL,
    "status" "text" NOT NULL,
    "occurred_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "status_event_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'applied'::"text", 'screening'::"text", 'assignment'::"text", 'interview'::"text", 'offer'::"text", 'rejected'::"text", 'withdrawn'::"text"])))
);

ALTER TABLE "public"."status_event" OWNER TO "postgres";

ALTER TABLE ONLY "public"."application_document"
    ADD CONSTRAINT "application_document_pkey" PRIMARY KEY ("application_id", "document_id");

ALTER TABLE ONLY "public"."application"
    ADD CONSTRAINT "application_id_user_key" UNIQUE ("id", "user_id");

ALTER TABLE ONLY "public"."application"
    ADD CONSTRAINT "application_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."document"
    ADD CONSTRAINT "document_id_user_key" UNIQUE ("id", "user_id");

ALTER TABLE ONLY "public"."document"
    ADD CONSTRAINT "document_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."document_version"
    ADD CONSTRAINT "document_version_id_document_user_key" UNIQUE ("id", "document_id", "user_id");

ALTER TABLE ONLY "public"."document_version"
    ADD CONSTRAINT "document_version_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."document_version"
    ADD CONSTRAINT "document_version_storage_key_key" UNIQUE ("storage_key");

ALTER TABLE ONLY "public"."interview"
    ADD CONSTRAINT "interview_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."status_event"
    ADD CONSTRAINT "status_event_pkey" PRIMARY KEY ("id");

-- Only indexes a query uses: applications and documents are read by owner and
-- filtered and sorted in code. interview is queried by nothing yet.

-- the check of application_document_version_fk when a version is deleted
CREATE INDEX "application_document_version_idx" ON "public"."application_document" USING "btree" ("document_version_id", "document_id", "user_id");

CREATE INDEX "application_user_idx" ON "public"."application" USING "btree" ("user_id");

CREATE INDEX "document_user_idx" ON "public"."document" USING "btree" ("user_id");

-- a document's versions, read with it
CREATE INDEX "document_version_document_idx" ON "public"."document_version" USING "btree" ("document_id", "uploaded_at" DESC);

-- an application's status history, in order
CREATE INDEX "status_event_application_idx" ON "public"."status_event" USING "btree" ("application_id", "occurred_at");

CREATE OR REPLACE TRIGGER "application_record_initial_status" AFTER INSERT ON "public"."application" FOR EACH ROW EXECUTE FUNCTION "public"."record_status_event"();

CREATE OR REPLACE TRIGGER "application_record_status_change" AFTER UPDATE OF "status", "status_changed_at" ON "public"."application" FOR EACH ROW WHEN ((("old"."status" IS DISTINCT FROM "new"."status") OR ("old"."status_changed_at" IS DISTINCT FROM "new"."status_changed_at"))) EXECUTE FUNCTION "public"."record_status_event"();

CREATE OR REPLACE TRIGGER "application_set_updated_at" BEFORE UPDATE ON "public"."application" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "document_set_updated_at" BEFORE UPDATE ON "public"."document" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "interview_set_updated_at" BEFORE UPDATE ON "public"."interview" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

ALTER TABLE ONLY "public"."application_document"
    ADD CONSTRAINT "application_document_application_fk" FOREIGN KEY ("application_id", "user_id") REFERENCES "public"."application"("id", "user_id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."application_document"
    ADD CONSTRAINT "application_document_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."application_document"
    ADD CONSTRAINT "application_document_version_fk" FOREIGN KEY ("document_version_id", "document_id", "user_id") REFERENCES "public"."document_version"("id", "document_id", "user_id") ON DELETE RESTRICT;

ALTER TABLE ONLY "public"."application"
    ADD CONSTRAINT "application_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."document"
    ADD CONSTRAINT "document_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."document_version"
    ADD CONSTRAINT "document_version_document_fk" FOREIGN KEY ("document_id", "user_id") REFERENCES "public"."document"("id", "user_id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."document_version"
    ADD CONSTRAINT "document_version_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."interview"
    ADD CONSTRAINT "interview_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."interview"
    ADD CONSTRAINT "interview_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."status_event"
    ADD CONSTRAINT "status_event_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."status_event"
    ADD CONSTRAINT "status_event_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "public"."application" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."application_document" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "application_document_read" ON "public"."application_document" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "application_document_write" ON "public"."application_document" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only")))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "application_read" ON "public"."application" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "application_write" ON "public"."application" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only")))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

ALTER TABLE "public"."document" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "document_read" ON "public"."document" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

ALTER TABLE "public"."document_version" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "document_version_delete" ON "public"."document_version" FOR DELETE USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "document_version_insert" ON "public"."document_version" FOR INSERT WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "document_version_select" ON "public"."document_version" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "document_write" ON "public"."document" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only")))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

ALTER TABLE "public"."interview" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "interview_read" ON "public"."interview" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "interview_write" ON "public"."interview" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only")))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

ALTER TABLE "public"."status_event" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "status_event_read" ON "public"."status_event" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));

CREATE POLICY "status_event_write" ON "public"."status_event" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only")))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";

GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

-- pg_dump writes grants relative to Postgres defaults, and Supabase grants anon
-- every new function by default privileges: the dump omits these revokes from anon.
REVOKE ALL ON FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text", "p_label" "text") FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text", "p_label" "text") FROM "anon";
GRANT ALL ON FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text", "p_label" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_document"("p_user_id" "uuid", "p_type" "text", "p_title" "text", "p_storage_key" "text", "p_file_name" "text", "p_media_type" "text", "p_size_bytes" integer, "p_language" "text", "p_label" "text") TO "service_role";

REVOKE ALL ON FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") FROM "anon";
GRANT ALL ON FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."delete_document"("p_user_id" "uuid", "p_document_id" "uuid") TO "service_role";

GRANT ALL ON FUNCTION "public"."record_status_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."record_status_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."record_status_event"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) FROM "anon";
GRANT ALL ON FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."replace_application_documents"("p_user_id" "uuid", "p_application_id" "uuid", "p_version_ids" "uuid"[]) TO "service_role";

GRANT ALL ON FUNCTION "public"."request_is_read_only"() TO "anon";
GRANT ALL ON FUNCTION "public"."request_is_read_only"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."request_is_read_only"() TO "service_role";

GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";

GRANT ALL ON TABLE "public"."application" TO "anon";
GRANT ALL ON TABLE "public"."application" TO "authenticated";
GRANT ALL ON TABLE "public"."application" TO "service_role";

GRANT ALL ON TABLE "public"."application_document" TO "anon";
GRANT ALL ON TABLE "public"."application_document" TO "authenticated";
GRANT ALL ON TABLE "public"."application_document" TO "service_role";

GRANT ALL ON TABLE "public"."document" TO "anon";
GRANT ALL ON TABLE "public"."document" TO "authenticated";
GRANT ALL ON TABLE "public"."document" TO "service_role";

GRANT ALL ON TABLE "public"."document_version" TO "anon";
GRANT ALL ON TABLE "public"."document_version" TO "authenticated";
GRANT ALL ON TABLE "public"."document_version" TO "service_role";

GRANT ALL ON TABLE "public"."interview" TO "anon";
GRANT ALL ON TABLE "public"."interview" TO "authenticated";
GRANT ALL ON TABLE "public"."interview" TO "service_role";

GRANT ALL ON TABLE "public"."status_event" TO "anon";
GRANT ALL ON TABLE "public"."status_event" TO "authenticated";
GRANT ALL ON TABLE "public"."status_event" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";

-- ---------------------------------------------------------------------------
-- Storage: the private documents bucket and its policies, which are separate
-- from the table policies. A file is reachable only by the user whose id is
-- the first segment of its key; there is no update policy, so a stored file
-- cannot be overwritten. The bucket's limits repeat the ones the app checks.
-- ---------------------------------------------------------------------------

INSERT INTO "storage"."buckets" ("id", "name", "public", "file_size_limit", "allowed_mime_types") VALUES
	('documents', 'documents', false, 4194304, '{application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/rtf,text/plain,image/png,image/jpeg,image/webp}');

CREATE POLICY "document_files_delete" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'documents'::"text") AND (("storage"."foldername"("name"))[1] = ( SELECT ("auth"."uid"())::"text" AS "uid")) AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "document_files_insert" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'documents'::"text") AND (("storage"."foldername"("name"))[1] = ( SELECT ("auth"."uid"())::"text" AS "uid")) AND (NOT ( SELECT "public"."request_is_read_only"() AS "request_is_read_only"))));

CREATE POLICY "document_files_select" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'documents'::"text") AND (("storage"."foldername"("name"))[1] = ( SELECT ("auth"."uid"())::"text" AS "uid"))));
