-- Proves that attach_document_version adds a version after those attached,
-- leaves them as they are, and reaches neither another user's application nor
-- another user's version.
--
-- Same impersonation and SQLSTATE matching as rls.test.sql.

begin;
select plan(9);

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-00000000000a', 'alice@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'bob@example.test');

insert into public.application (id, user_id, company_name, position_title)
values
  ('a0000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'Acme', 'Engineer'),
  ('a0000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'Initech', 'Engineer');

insert into public.document (id, user_id, type, title)
values
  ('d0000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-00000000000a', 'cv', 'Alice''s CV'),
  ('d0000000-0000-4000-8000-0000000000ac', '00000000-0000-4000-8000-00000000000a', 'cover_letter', 'Alice''s letter'),
  ('d0000000-0000-4000-8000-0000000000bb', '00000000-0000-4000-8000-00000000000b', 'cv', 'Bob''s CV');

insert into public.document_version (id, user_id, document_id, storage_key, file_name, media_type, size_bytes)
values
  ('e0000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a',
   'd0000000-0000-4000-8000-0000000000aa', 'alice/cv-1', 'cv-1.pdf', 'application/pdf', 1000),
  ('e0000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a',
   'd0000000-0000-4000-8000-0000000000aa', 'alice/cv-2', 'cv-2.pdf', 'application/pdf', 1000),
  ('e0000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000a',
   'd0000000-0000-4000-8000-0000000000ac', 'alice/letter-1', 'letter-1.pdf', 'application/pdf', 1000),
  ('e0000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b',
   'd0000000-0000-4000-8000-0000000000bb', 'bob/cv-1', 'bob.pdf', 'application/pdf', 1000);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

select lives_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a1') $$,
  'alice attaches a version to her application'
);
select lives_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000c1') $$,
  'and a version of another document'
);
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a2') $$,
  '23505', null, 'another version of an attached document is refused'
);
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000b1') $$,
  '23503', null, 'bob''s version does not exist for alice'
);
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000b1', 'e0000000-0000-4000-8000-0000000000a1') $$,
  '23503', null, 'bob''s application does not exist for alice'
);
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000b',
       'a0000000-0000-4000-8000-0000000000b1', 'e0000000-0000-4000-8000-0000000000b1') $$,
  '23503', null, 'nor does it when alice names bob as the user'
);
select results_eq(
  $$ select document_version_id, position::integer from public.application_document order by position $$,
  $$ values ('e0000000-0000-4000-8000-0000000000a1'::uuid, 1), ('e0000000-0000-4000-8000-0000000000c1'::uuid, 2) $$,
  'the versions are attached in the order they were added'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","app_metadata":{"read_only":true}}',
  true
);
-- The lock on the application needs the right to change it.
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a2') $$,
  '23503', null, 'a read-only account attaches nothing'
);

set local role anon;
select throws_ok(
  $$ select public.attach_document_version('00000000-0000-4000-8000-00000000000a',
       'a0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a2') $$,
  '42501', null, 'a visitor cannot call it'
);

select * from finish();
rollback;
