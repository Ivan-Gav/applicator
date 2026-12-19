-- Proves that a permission to upload is redeemed once and only before it
-- expires, that it lasts ten minutes, and that a user reaches no permission of
-- another's, nor a visitor any.
--
-- Same impersonation and SQLSTATE matching as rls.test.sql.

begin;
select plan(16);

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-00000000000a', 'alice@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'bob@example.test');

insert into public.upload_permission
  (token_hash, user_id, sealed_access_token, document_type, document_title, expires_at)
values
  ('alice-expired', '00000000-0000-4000-8000-00000000000a', 'sealed', 'cover_letter', 'Old', now() - interval '1 second'),
  ('bob-valid', '00000000-0000-4000-8000-00000000000b', 'sealed', 'cover_letter', 'Bob''s', now() + interval '1 minute');

-- Alice ----------------------------------------------------------------------

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

select lives_ok(
  $$ insert into public.upload_permission (token_hash, user_id, sealed_access_token, document_type, document_title, document_language)
     values ('alice-valid', '00000000-0000-4000-8000-00000000000a', 'sealed', 'cover_letter', 'Letter', 'en') $$,
  'alice can store a permission of her own'
);
select is(
  (select expires_at - now() from public.upload_permission where token_hash = 'alice-valid'),
  interval '10 minutes',
  'a permission lasts ten minutes'
);
select throws_ok(
  $$ insert into public.upload_permission (token_hash, user_id, sealed_access_token, document_type, document_title)
     values ('forged', '00000000-0000-4000-8000-00000000000b', 'sealed', 'cover_letter', 'Forged') $$,
  '42501', null, 'alice cannot store a permission in bob''s name'
);
select is(
  (select count(*) from public.upload_permission where token_hash = 'bob-valid'),
  0::bigint,
  'alice does not see bob''s permission'
);
select is_empty(
  $$ delete from public.upload_permission where token_hash = 'bob-valid' returning token_hash $$,
  'alice cannot delete bob''s permission'
);
select throws_ok(
  $$ update public.upload_permission set expires_at = now() + interval '1 day' where token_hash = 'alice-valid' $$,
  '42501', null, 'a permission cannot be extended'
);
select throws_ok(
  $$ select * from public.redeem_upload_permission('alice-valid') $$,
  '42501', null, 'a signed-in user does not redeem: only the upload request, which has no session, does'
);

-- Read-only account ----------------------------------------------------------

select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","app_metadata":{"read_only":true}}',
  true
);
select throws_ok(
  $$ insert into public.upload_permission (token_hash, user_id, sealed_access_token, document_type, document_title)
     values ('read-only', '00000000-0000-4000-8000-00000000000a', 'sealed', 'cover_letter', 'Letter') $$,
  '42501', null, 'a read-only account cannot store a permission'
);
select is_empty(
  $$ delete from public.upload_permission where token_hash = 'alice-valid' returning token_hash $$,
  'a read-only account cannot delete a permission'
);

-- The upload request ---------------------------------------------------------

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select * from public.upload_permission $$,
  '42501', null, 'a visitor cannot read permissions'
);
select is_empty(
  $$ select * from public.redeem_upload_permission('unknown') $$,
  'an unknown token redeems nothing'
);
select is_empty(
  $$ select * from public.redeem_upload_permission('alice-expired') $$,
  'an expired permission redeems nothing'
);
select results_eq(
  $$ select user_id, document_type, document_title, document_language
     from public.redeem_upload_permission('alice-valid') $$,
  $$ values ('00000000-0000-4000-8000-00000000000a'::uuid, 'cover_letter', 'Letter', 'en') $$,
  'a valid permission redeems as its owner''s, with the document it describes'
);
select is_empty(
  $$ select * from public.redeem_upload_permission('alice-valid') $$,
  'the same permission redeems nothing the second time'
);

reset role;
select is(
  (select array_agg(token_hash order by token_hash) from public.upload_permission
   where token_hash in ('alice-expired', 'alice-valid', 'bob-valid')),
  array['alice-expired', 'bob-valid'],
  'redeeming removes that permission only'
);
delete from auth.users where id = '00000000-0000-4000-8000-00000000000b';
select is(
  (select count(*) from public.upload_permission where token_hash = 'bob-valid'),
  0::bigint,
  'deleting a user deletes their permissions'
);

select * from finish();
rollback;
