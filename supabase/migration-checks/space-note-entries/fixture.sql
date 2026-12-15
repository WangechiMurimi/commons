-- Card notes for 20261215130000_space_note_entries.sql to move, loaded at
-- 20261215120000 (the schema just before it). Run by
-- scripts/check-space-note-copy.sh; check.sql says what should come out.
--
-- A and B are two members. Cases:
--   V Animals   live personal: existing text, two notes (one without a title),
--               a Let go note, a null note and a blank one
--   V Recipes   live personal with no space_notes row
--   V Old       deleted personal: its note can't be opened again
--   V Furniture shared by A and B, each with a private note on one item
--   V Ideas     two shared spaces with the same name
--   B already has a live "Notes from V Furniture" space with text in it

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('77777777-0000-0000-0000-00000000000a', 'note-copy-a@example.test', 'authenticated', 'authenticated', '{"display_name":"A"}'),
  ('77777777-0000-0000-0000-00000000000b', 'note-copy-b@example.test', 'authenticated', 'authenticated', '{"display_name":"B"}');

insert into public.spaces (id, kind, name) values
  ('77777777-0000-0000-0001-000000000001', 'personal', 'V Animals'),
  ('77777777-0000-0000-0001-000000000002', 'personal', 'V Recipes'),
  ('77777777-0000-0000-0001-000000000003', 'personal', 'V Old'),
  ('77777777-0000-0000-0001-000000000004', 'shared', 'V Furniture'),
  ('77777777-0000-0000-0001-000000000005', 'shared', 'V Ideas'),
  ('77777777-0000-0000-0001-000000000006', 'shared', 'V Ideas'),
  ('77777777-0000-0000-0001-000000000007', 'personal', 'Notes from V Furniture');

insert into public.space_members (space_id, user_id, role) values
  ('77777777-0000-0000-0001-000000000001', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000002', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000003', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000004', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000004', '77777777-0000-0000-0000-00000000000b', 'member'),
  ('77777777-0000-0000-0001-000000000005', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000006', '77777777-0000-0000-0000-00000000000a', 'owner'),
  ('77777777-0000-0000-0001-000000000007', '77777777-0000-0000-0000-00000000000b', 'owner');

update public.space_notes set body = 'Already written', version = version + 1
where space_id = '77777777-0000-0000-0001-000000000001';
update public.space_notes set body = 'B already wrote this', version = version + 1
where space_id = '77777777-0000-0000-0001-000000000007';
delete from public.space_notes where space_id = '77777777-0000-0000-0001-000000000002';

insert into public.items (id, space_id, url, normalized_url, title, added_by) values
  ('77777777-0000-0000-0002-000000000001', '77777777-0000-0000-0001-000000000001', 'https://example.com/otter', 'https://example.com/otter', 'Otter', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000002', '77777777-0000-0000-0001-000000000001', 'https://www.example.com/fox', 'https://example.com/fox', null, '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000003', '77777777-0000-0000-0001-000000000001', 'https://example.com/released', 'https://example.com/released', 'Released', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000004', '77777777-0000-0000-0001-000000000001', 'https://example.com/no-note', 'https://example.com/no-note', 'No note', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000005', '77777777-0000-0000-0001-000000000001', 'https://example.com/blank', 'https://example.com/blank', 'Blank', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000006', '77777777-0000-0000-0001-000000000002', 'https://example.com/bread', 'https://example.com/bread', 'Bread', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000007', '77777777-0000-0000-0001-000000000003', 'https://example.com/old', 'https://example.com/old', 'Old thing', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000008', '77777777-0000-0000-0001-000000000004', 'https://example.com/chair', 'https://example.com/chair', 'Chair', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000009', '77777777-0000-0000-0001-000000000005', 'https://example.com/idea-1', 'https://example.com/idea-1', 'Idea 1', '77777777-0000-0000-0000-00000000000a'),
  ('77777777-0000-0000-0002-000000000010', '77777777-0000-0000-0001-000000000006', 'https://example.com/idea-2', 'https://example.com/idea-2', 'Idea 2', '77777777-0000-0000-0000-00000000000a');

insert into public.member_item_state (item_id, user_id, note, expires_at, created_at, deleted_at, deleted_reason) values
  ('77777777-0000-0000-0002-000000000001', '77777777-0000-0000-0000-00000000000a', 'First otter note', now() + interval '90 days', now() - interval '6 days', null, null),
  ('77777777-0000-0000-0002-000000000002', '77777777-0000-0000-0000-00000000000a', E'  Fox, no title \n', now() + interval '90 days', now() - interval '5 days', null, null),
  ('77777777-0000-0000-0002-000000000003', '77777777-0000-0000-0000-00000000000a', 'Released but kept', now() + interval '90 days', now() - interval '4 days', now(), 'released'),
  ('77777777-0000-0000-0002-000000000004', '77777777-0000-0000-0000-00000000000a', null, now() + interval '90 days', now() - interval '3 days', null, null),
  ('77777777-0000-0000-0002-000000000005', '77777777-0000-0000-0000-00000000000a', E' \n ', now() + interval '90 days', now() - interval '3 days', null, null),
  ('77777777-0000-0000-0002-000000000006', '77777777-0000-0000-0000-00000000000a', 'Bread note', now() + interval '90 days', now() - interval '3 days', null, null),
  ('77777777-0000-0000-0002-000000000007', '77777777-0000-0000-0000-00000000000a', 'From a deleted space', now() + interval '90 days', now() - interval '3 days', null, null),
  ('77777777-0000-0000-0002-000000000008', '77777777-0000-0000-0000-00000000000a', 'A on the chair', now() + interval '90 days', now() - interval '2 days', null, null),
  ('77777777-0000-0000-0002-000000000008', '77777777-0000-0000-0000-00000000000b', 'B on the chair', now() + interval '90 days', now() - interval '2 days', null, null),
  ('77777777-0000-0000-0002-000000000009', '77777777-0000-0000-0000-00000000000a', 'Idea one', now() + interval '90 days', now() - interval '2 days', null, null),
  ('77777777-0000-0000-0002-000000000010', '77777777-0000-0000-0000-00000000000a', 'Idea two', now() + interval '90 days', now() - interval '1 day', null, null);

-- Deleted after its note was written, as delete_space does.
update public.spaces set deleted_at = now() where id = '77777777-0000-0000-0001-000000000003';
