-- The job description of an application: markdown, stored as it was typed or
-- pasted. Its length is checked by the application schema.
ALTER TABLE "public"."application" ADD COLUMN "job_description" "text";
