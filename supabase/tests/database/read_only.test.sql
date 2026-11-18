-- Proves that a read-only account reads its rows and files and writes none of
-- them, on every table and in the documents bucket, while an ordinary account
-- keeps every write it had.
--
-- Impersonation as in rls.test.sql. The read-only flag is the claim
-- app_metadata.read_only in request.jwt.claims, which auth.jwt() reads.
--
-- A refused insert raises 42501. A refused update or delete raises nothing and
-- finds no row, so each is run with `returning` and must come back empty.
-- Every refused statement is repeated by the ordinary account, which must
-- succeed: that rules out a missing grant or a constraint as the cause.
-- Updates of document_version and of stored files have no policy for anyone;
-- they are checked for the read-only account only.

begin;
select plan(51);

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-00000000000a', 'alice@example.test'),
  ('00000000-0000-4000-8000-00000000000d', 'read-only@example.test');

insert into public.application (id, user_id, company_name, position_title, status)
values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'Acme', 'Alice''s application', 'applied'),
  ('10000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-00000000000d', 'Acme', 'Demo application', 'applied');

insert into public.interview (id, user_id, application_id)
values
  ('20000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a'),
  ('20000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d');

insert into public.document (id, user_id, type, title)
values
  ('30000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'cv', 'Alice''s CV'),
  ('30000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', 'cover_letter', 'Alice''s letter'),
  ('30000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-00000000000d', 'cv', 'Demo CV'),
  ('30000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-00000000000d', 'cover_letter', 'Demo letter');

insert into public.document_version (id, user_id, document_id, storage_key, file_name, media_type, size_bytes)
values
  ('40000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1',
   '00000000-0000-4000-8000-00000000000a/50000000-0000-4000-8000-0000000000a1', 'cv.pdf', 'application/pdf', 100),
  ('40000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a2',
   '00000000-0000-4000-8000-00000000000a/50000000-0000-4000-8000-0000000000a2', 'letter.pdf', 'application/pdf', 100),
  ('40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-00000000000d', '30000000-0000-4000-8000-0000000000d1',
   '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d1', 'cv.pdf', 'application/pdf', 100),
  ('40000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-00000000000d', '30000000-0000-4000-8000-0000000000d2',
   '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d2', 'letter.pdf', 'application/pdf', 100);

insert into public.application_document (user_id, application_id, document_id, document_version_id, position)
values
  ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a',
   '30000000-0000-4000-8000-0000000000a1', '40000000-0000-4000-8000-0000000000a1', 1),
  ('00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d',
   '30000000-0000-4000-8000-0000000000d1', '40000000-0000-4000-8000-0000000000d1', 1);

insert into storage.objects (bucket_id, name, owner_id)
values
  ('documents', '00000000-0000-4000-8000-00000000000a/50000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a'),
  ('documents', '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-00000000000d');

set local role authenticated;
select set_config('storage.allow_delete_query', 'true', true);

-- Read-only account: reads --------------------------------------------------

select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000d","role":"authenticated","app_metadata":{"provider":"email","read_only":true}}',
  true
);

select is(public.request_is_read_only(), true, 'the read-only claim is recognised');

select is((select count(*) from public.application), 1::bigint, 'read-only: selects its application');
select is((select count(*) from public.status_event), 1::bigint, 'read-only: selects its status event');
select is((select count(*) from public.interview), 1::bigint, 'read-only: selects its interview');
select is((select count(*) from public.document), 2::bigint, 'read-only: selects its documents');
select is((select count(*) from public.document_version), 2::bigint, 'read-only: selects its document versions');
select is((select count(*) from public.application_document), 1::bigint, 'read-only: selects its attachment');
select is((select count(*) from storage.objects where bucket_id = 'documents'), 1::bigint, 'read-only: lists its file');

-- Read-only account: inserts ------------------------------------------------

select throws_ok(
  $$ insert into public.application (user_id, company_name, position_title)
     values ('00000000-0000-4000-8000-00000000000d', 'Acme', 'new') $$,
  '42501', null, 'read-only: cannot insert an application'
);
select throws_ok(
  $$ insert into public.status_event (user_id, application_id, status)
     values ('00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d', 'offer') $$,
  '42501', null, 'read-only: cannot insert a status event'
);
select throws_ok(
  $$ insert into public.interview (user_id, application_id)
     values ('00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d') $$,
  '42501', null, 'read-only: cannot insert an interview'
);
select throws_ok(
  $$ insert into public.document (user_id, type, title)
     values ('00000000-0000-4000-8000-00000000000d', 'cv', 'new') $$,
  '42501', null, 'read-only: cannot insert a document'
);
select throws_ok(
  $$ insert into public.document_version (user_id, document_id, storage_key, file_name, media_type, size_bytes)
     values ('00000000-0000-4000-8000-00000000000d', '30000000-0000-4000-8000-0000000000d1',
             '00000000-0000-4000-8000-00000000000d/new', 'new.pdf', 'application/pdf', 100) $$,
  '42501', null, 'read-only: cannot insert a document version'
);
select throws_ok(
  $$ insert into public.application_document (user_id, application_id, document_id, document_version_id, position)
     values ('00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d',
             '30000000-0000-4000-8000-0000000000d2', '40000000-0000-4000-8000-0000000000d2', 2) $$,
  '42501', null, 'read-only: cannot insert an attachment'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('documents', '00000000-0000-4000-8000-00000000000d/new', '00000000-0000-4000-8000-00000000000d') $$,
  '42501', null, 'read-only: cannot upload a file'
);

-- Read-only account: updates ------------------------------------------------

select is_empty(
  $$ update public.application set position_title = 'changed'
     where id = '10000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot update an application'
);
select is_empty(
  $$ update public.status_event set status = 'offer'
     where application_id = '10000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot update a status event'
);
select is_empty(
  $$ update public.interview set notes = 'changed'
     where id = '20000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot update an interview'
);
select is_empty(
  $$ update public.document set title = 'changed'
     where id = '30000000-0000-4000-8000-0000000000d1' returning id $$,
  'read-only: cannot update a document'
);
select is_empty(
  $$ update public.document_version set label = 'changed'
     where id = '40000000-0000-4000-8000-0000000000d1' returning id $$,
  'read-only: cannot update a document version'
);
select is_empty(
  $$ update public.application_document set position = 5
     where application_id = '10000000-0000-4000-8000-00000000000d' returning position $$,
  'read-only: cannot update an attachment'
);
select is_empty(
  $$ update storage.objects set name = '00000000-0000-4000-8000-00000000000d/renamed'
     where name = '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d1' returning id $$,
  'read-only: cannot overwrite a file'
);

-- Read-only account: deletes ------------------------------------------------

select is_empty(
  $$ delete from storage.objects
     where name = '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d1' returning id $$,
  'read-only: cannot delete a file'
);
select is_empty(
  $$ delete from public.application_document
     where application_id = '10000000-0000-4000-8000-00000000000d' returning position $$,
  'read-only: cannot delete an attachment'
);
select is_empty(
  $$ delete from public.interview where id = '20000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot delete an interview'
);
select is_empty(
  $$ delete from public.status_event
     where application_id = '10000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot delete a status event'
);
select is_empty(
  $$ delete from public.document_version where id = '40000000-0000-4000-8000-0000000000d2' returning id $$,
  'read-only: cannot delete a document version'
);
select is_empty(
  $$ delete from public.document where id = '30000000-0000-4000-8000-0000000000d2' returning id $$,
  'read-only: cannot delete a document'
);
select is_empty(
  $$ delete from public.application where id = '10000000-0000-4000-8000-00000000000d' returning id $$,
  'read-only: cannot delete an application'
);

-- Ordinary account: the same writes succeed ---------------------------------

select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","app_metadata":{"provider":"email"}}',
  true
);

select is(public.request_is_read_only(), false, 'an absent read-only claim means writable');

select lives_ok(
  $$ insert into public.application (user_id, company_name, position_title)
     values ('00000000-0000-4000-8000-00000000000a', 'Acme', 'new') $$,
  'ordinary: inserts an application'
);
select lives_ok(
  $$ insert into public.status_event (user_id, application_id, status)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'offer') $$,
  'ordinary: inserts a status event'
);
select lives_ok(
  $$ insert into public.interview (user_id, application_id)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a') $$,
  'ordinary: inserts an interview'
);
select lives_ok(
  $$ insert into public.document (user_id, type, title)
     values ('00000000-0000-4000-8000-00000000000a', 'cv', 'new') $$,
  'ordinary: inserts a document'
);
select lives_ok(
  $$ insert into public.document_version (user_id, document_id, storage_key, file_name, media_type, size_bytes)
     values ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1',
             '00000000-0000-4000-8000-00000000000a/new', 'new.pdf', 'application/pdf', 100) $$,
  'ordinary: inserts a document version'
);
select lives_ok(
  $$ insert into public.application_document (user_id, application_id, document_id, document_version_id, position)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a',
             '30000000-0000-4000-8000-0000000000a2', '40000000-0000-4000-8000-0000000000a2', 2) $$,
  'ordinary: inserts an attachment'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('documents', '00000000-0000-4000-8000-00000000000a/new', '00000000-0000-4000-8000-00000000000a') $$,
  'ordinary: uploads a file'
);

select isnt_empty(
  $$ update public.application set position_title = 'changed'
     where id = '10000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: updates an application'
);
select isnt_empty(
  $$ update public.status_event set status = 'offer'
     where application_id = '10000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: updates a status event'
);
select isnt_empty(
  $$ update public.interview set notes = 'changed'
     where id = '20000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: updates an interview'
);
select isnt_empty(
  $$ update public.document set title = 'changed'
     where id = '30000000-0000-4000-8000-0000000000a1' returning id $$,
  'ordinary: updates a document'
);
select isnt_empty(
  $$ update public.application_document set position = 5
     where application_id = '10000000-0000-4000-8000-00000000000a' and position = 1 returning position $$,
  'ordinary: updates an attachment'
);

select isnt_empty(
  $$ delete from storage.objects
     where name = '00000000-0000-4000-8000-00000000000a/50000000-0000-4000-8000-0000000000a1' returning id $$,
  'ordinary: deletes a file'
);
select isnt_empty(
  $$ delete from public.application_document
     where application_id = '10000000-0000-4000-8000-00000000000a' returning position $$,
  'ordinary: deletes an attachment'
);
select isnt_empty(
  $$ delete from public.interview where id = '20000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: deletes an interview'
);
select isnt_empty(
  $$ delete from public.status_event
     where application_id = '10000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: deletes a status event'
);
select isnt_empty(
  $$ delete from public.document_version where id = '40000000-0000-4000-8000-0000000000a2' returning id $$,
  'ordinary: deletes a document version'
);
select isnt_empty(
  $$ delete from public.document where id = '30000000-0000-4000-8000-0000000000a2' returning id $$,
  'ordinary: deletes a document'
);
select isnt_empty(
  $$ delete from public.application where id = '10000000-0000-4000-8000-00000000000a' returning id $$,
  'ordinary: deletes an application'
);

-- After all of it ------------------------------------------------------------

reset role;

select is(
  (select count(*) from public.application_document
   where user_id = '00000000-0000-4000-8000-00000000000d'),
  1::bigint,
  'the read-only account''s attachment survived'
);
select is(
  (select count(*) from storage.objects
   where name = '00000000-0000-4000-8000-00000000000d/50000000-0000-4000-8000-0000000000d1'),
  1::bigint,
  'the read-only account''s file survived'
);

select * from finish();
rollback;
