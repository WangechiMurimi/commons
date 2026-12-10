-- Local development data, loaded by `supabase db reset`. Never run this
-- against a hosted project: the passwords below are public.
--
-- Sign in as alice@example.test or bob@example.test with password123.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  -- GoTrue can't read NULL in these token columns, so seed them empty.
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000'::uuid, id, 'authenticated', 'authenticated', email,
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}'::jsonb, jsonb_build_object('display_name', display_name),
  now(), now(), '', '', '', ''
from (values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'alice@example.test', 'Alice'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'bob@example.test', 'Bob')
) as seed_user (id, email, display_name);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  id::text, id,
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users
where email in ('alice@example.test', 'bob@example.test');

-- Spaces: one personal space each, and Furniture shared by both.
insert into public.spaces (id, kind, name) values
  ('a0000000-0000-0000-0000-000000000001', 'personal', 'Animals'),
  ('b0000000-0000-0000-0000-000000000001', 'personal', 'Recipes'),
  ('f0000000-0000-0000-0000-000000000001', 'shared', 'Furniture');

insert into public.space_members (space_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'owner'),
  ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'member');

insert into public.items (id, space_id, url, normalized_url, title, source, added_by) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/otters', 'https://example.com/otters', 'Otters holding hands', 'example.com',
   '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001',
   'https://example.com/bread', 'https://example.com/bread', 'No-knead bread', 'example.com',
   '22222222-2222-2222-2222-222222222222'),
  ('c0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/chair', 'https://example.com/chair', 'Restoring a mid-century chair', 'example.com',
   '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/shelves', 'https://example.com/shelves', 'Floating shelves', 'example.com',
   '22222222-2222-2222-2222-222222222222');

-- alice has opened one Furniture item; bob hasn't seen the chair yet, so he
-- has no row for it (ADR 0015: rows start on first view).
insert into public.member_item_state (item_id, user_id, status, note, expires_at, opened_at) values
  ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'unopened', 'For the weekend', now() + interval '3 months', null),
  ('c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'unopened', null, now() + interval '3 months', null),
  ('c0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'in_progress', 'Stopped at sanding', now() + interval '4 months', now()),
  ('c0000000-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 'unopened', null, now() + interval '3 months', null);
