-- Local development data, loaded by `supabase db reset`. Never run this
-- against a hosted project: the passwords below are public.
--
-- Sign in as alice@example.com or bob@example.com with password123. IDs start
-- with 5eed and emails use example.com so they never clash with the test data.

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
  ('5eed0000-0000-0000-0000-00000000000a'::uuid, 'alice@example.com', 'Alice'),
  ('5eed0000-0000-0000-0000-00000000000b'::uuid, 'bob@example.com', 'Bob')
) as seed_user (id, email, display_name);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  id::text, id,
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users
where email in ('alice@example.com', 'bob@example.com');

-- Spaces: one personal space each, and Furniture shared by both.
insert into public.spaces (id, kind, name, colour) values
  ('5eed0000-0000-0000-0001-000000000001', 'personal', 'Animals', 'sage'),
  ('5eed0000-0000-0000-0001-000000000002', 'personal', 'Recipes', 'clay'),
  ('5eed0000-0000-0000-0001-000000000003', 'shared', 'Furniture', 'mist');

insert into public.space_members (space_id, user_id, role) values
  ('5eed0000-0000-0000-0001-000000000001', '5eed0000-0000-0000-0000-00000000000a', 'owner'),
  ('5eed0000-0000-0000-0001-000000000002', '5eed0000-0000-0000-0000-00000000000b', 'owner'),
  ('5eed0000-0000-0000-0001-000000000003', '5eed0000-0000-0000-0000-00000000000a', 'owner'),
  ('5eed0000-0000-0000-0001-000000000003', '5eed0000-0000-0000-0000-00000000000b', 'member');

insert into public.items (id, space_id, url, normalized_url, title, source, kind, meta, added_by) values
  ('5eed0000-0000-0000-0002-000000000001', '5eed0000-0000-0000-0001-000000000001',
   'https://example.com/otters', 'https://example.com/otters', 'Otters holding hands', 'example.com',
   'video', '2 min', '5eed0000-0000-0000-0000-00000000000a'),
  ('5eed0000-0000-0000-0002-000000000002', '5eed0000-0000-0000-0001-000000000002',
   'https://example.com/bread', 'https://example.com/bread', 'No-knead bread', 'example.com',
   'article', '6 min read', '5eed0000-0000-0000-0000-00000000000b'),
  ('5eed0000-0000-0000-0002-000000000003', '5eed0000-0000-0000-0001-000000000003',
   'https://example.com/chair', 'https://example.com/chair', 'Restoring a mid-century chair', 'example.com',
   'video', '18 min', '5eed0000-0000-0000-0000-00000000000a'),
  ('5eed0000-0000-0000-0002-000000000004', '5eed0000-0000-0000-0001-000000000003',
   'https://example.com/shelves', 'https://example.com/shelves', 'Floating shelves', 'example.com',
   'visual', '9 slides', '5eed0000-0000-0000-0000-00000000000b');

-- alice has opened one Furniture item; bob hasn't seen the chair yet, so he
-- has no row for it (ADR 0015: rows start on first view).
insert into public.member_item_state (item_id, user_id, status, stop_point, expires_at, opened_at, not_finished_bonus_used) values
  ('5eed0000-0000-0000-0002-000000000001', '5eed0000-0000-0000-0000-00000000000a', 'unopened', null, now() + interval '90 days', null, false),
  ('5eed0000-0000-0000-0002-000000000002', '5eed0000-0000-0000-0000-00000000000b', 'unopened', null, now() + interval '90 days', null, false),
  ('5eed0000-0000-0000-0002-000000000003', '5eed0000-0000-0000-0000-00000000000a', 'in_progress', 'Stopped at sanding', now() + interval '120 days', now(), true),
  ('5eed0000-0000-0000-0002-000000000004', '5eed0000-0000-0000-0000-00000000000b', 'unopened', null, now() + interval '90 days', null, false);

-- Item notes live in the space note as entries under the item's title and
-- link (ADR 0019); in a shared space the header also names the writer.
update public.space_notes set body = E'From "Otters holding hands" · https://example.com/otters\nFor the weekend', version = version + 1
where space_id = '5eed0000-0000-0000-0001-000000000001';
update public.space_notes set body = E'From "Restoring a mid-century chair" · https://example.com/chair · Alice\nFor the hallway', version = version + 1
where space_id = '5eed0000-0000-0000-0001-000000000003';

-- alice follows one feed into Animals, with one post waiting in its queue.
insert into public.feeds (id, user_id, space_id, url, title) values
  ('5eed0000-0000-0000-0003-000000000001', '5eed0000-0000-0000-0000-00000000000a',
   '5eed0000-0000-0000-0001-000000000001', 'https://example.com/otters.xml', 'Otter news');

insert into public.feed_entries (feed_id, guid, url, title, published_at) values
  ('5eed0000-0000-0000-0003-000000000001', 'otters-2', 'https://example.com/otters/2',
   'Otters and their favourite rocks', now() - interval '1 day');
