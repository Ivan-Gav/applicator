-- Applicator: read-only accounts
--
-- An account whose app_metadata holds "read_only": true may read its own rows
-- and files and write none of them. Only the service role can set
-- app_metadata, and it travels in the access token, so the check needs no query.
--
-- Each owner policy is split in two: reading keeps its condition; writing
-- also requires an account that is not read-only. Permissive policies combine
-- with OR, so the read policy alone admits a read-only account's selects.
--
-- A refused insert raises 42501; a refused update or delete finds no row.

create function public.request_is_read_only()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'read_only')::boolean, false);
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

drop policy application_owner on public.application;
create policy application_read on public.application
  for select using ((select auth.uid()) = user_id);
create policy application_write on public.application
  for all
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()))
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

drop policy status_event_owner on public.status_event;
create policy status_event_read on public.status_event
  for select using ((select auth.uid()) = user_id);
create policy status_event_write on public.status_event
  for all
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()))
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

drop policy interview_owner on public.interview;
create policy interview_read on public.interview
  for select using ((select auth.uid()) = user_id);
create policy interview_write on public.interview
  for all
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()))
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

drop policy document_owner on public.document;
create policy document_read on public.document
  for select using ((select auth.uid()) = user_id);
create policy document_write on public.document
  for all
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()))
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

-- Still no update policy: a stored version cannot be changed by anyone.
drop policy document_version_insert on public.document_version;
drop policy document_version_delete on public.document_version;
create policy document_version_insert on public.document_version
  for insert
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));
create policy document_version_delete on public.document_version
  for delete
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

drop policy application_document_owner on public.application_document;
create policy application_document_read on public.application_document
  for select using ((select auth.uid()) = user_id);
create policy application_document_write on public.application_document
  for all
  using ((select auth.uid()) = user_id and not (select public.request_is_read_only()))
  with check ((select auth.uid()) = user_id and not (select public.request_is_read_only()));

-- ---------------------------------------------------------------------------
-- Storage: the documents bucket. Reading is unchanged; still no update policy.
-- ---------------------------------------------------------------------------

drop policy document_files_insert on storage.objects;
drop policy document_files_delete on storage.objects;

create policy document_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and not (select public.request_is_read_only())
  );

create policy document_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and not (select public.request_is_read_only())
  );
