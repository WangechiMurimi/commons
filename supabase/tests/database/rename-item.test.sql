begin;
select plan(24);

-- alice owns Animals (personal) and Furniture (shared). bob and dave are
-- members of Furniture; carol is an outsider. eve added an item to Furniture,
-- then left. The runner's adder deleted their account.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');
select tests.create_user('44444444-4444-4444-4444-444444444444', 'dave@example.test');
select tests.create_user('55555555-5555-5555-5555-555555555555', 'eve@example.test');

select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555');

insert into public.items (id, space_id, url, normalized_url, title, added_by) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/otter', 'https://example.com/otter', 'Otter', '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/chair', 'https://example.com/chair', 'Chair', '22222222-2222-2222-2222-222222222222'),
  ('c0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/table', 'https://example.com/table', 'Table', '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/runner', 'https://example.com/runner', 'Runner', null),
  ('c0000000-0000-0000-0000-000000000005', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/stool', 'https://example.com/stool', 'Stool', '22222222-2222-2222-2222-222222222222'),
  ('c0000000-0000-0000-0000-000000000006', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/bench', 'https://example.com/bench', 'Bench', '22222222-2222-2222-2222-222222222222'),
  ('c0000000-0000-0000-0000-000000000007', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/shelf', 'https://example.com/shelf', 'Shelf', '55555555-5555-5555-5555-555555555555');

-- bob let the stool go; his bench is past its timer but not yet swept to Let go.
insert into public.member_item_state (item_id, user_id, status, expires_at, deleted_at, deleted_reason) values
  ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'unopened', now() + interval '60 days', null, null),
  ('c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'read_later', now() + interval '45 days', null, null),
  ('c0000000-0000-0000-0000-000000000005', '22222222-2222-2222-2222-222222222222', 'unopened', now() + interval '45 days', now(), 'released'),
  ('c0000000-0000-0000-0000-000000000006', '22222222-2222-2222-2222-222222222222', 'unopened', now() - interval '1 day', null, null);

insert into public.space_notes (space_id, body) values
  ('f0000000-0000-0000-0000-000000000001', E'From "Chair" · https://example.com/chair · bob\nFor the hallway')
on conflict (space_id) do update set body = excluded.body, version = public.space_notes.version + 1;

delete from public.space_members
where space_id = 'f0000000-0000-0000-0000-000000000001' and user_id = '55555555-5555-5555-5555-555555555555';

-- A personal space
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  $$select id, title from public.rename_item('c0000000-0000-0000-0000-000000000001', '  Sea otter ')$$,
  $$values ('c0000000-0000-0000-0000-000000000001'::uuid, 'Sea otter')$$,
  'The owner renames an item in their personal space, trimmed'
);

select is(
  (select expires_at from public.member_item_state
    where item_id = 'c0000000-0000-0000-0000-000000000001' and user_id = '11111111-1111-1111-1111-111111111111'),
  now() + interval '60 days',
  'Renaming leaves the timer unchanged'
);

-- A shared space: the adder and the owner
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  $$select title from public.rename_item('c0000000-0000-0000-0000-000000000002', 'Oak chair')$$,
  $$values ('Oak chair'::text)$$,
  'The member who added an item renames it'
);

select is(
  (select expires_at from public.member_item_state
    where item_id = 'c0000000-0000-0000-0000-000000000002' and user_id = '22222222-2222-2222-2222-222222222222'),
  now() + interval '45 days',
  'Renaming leaves the adder''s timer unchanged'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  $$select title from public.rename_item('c0000000-0000-0000-0000-000000000002', 'Walnut chair')$$,
  $$values ('Walnut chair'::text)$$,
  'The owner renames an item another member added'
);

select is(
  (select body from public.space_notes where space_id = 'f0000000-0000-0000-0000-000000000001'),
  E'From "Chair" · https://example.com/chair · bob\nFor the hallway',
  'Past note entries keep the title they were written with'
);

select is_empty(
  $$select 1 from public.member_item_state
    where item_id = 'c0000000-0000-0000-0000-000000000002' and user_id = '11111111-1111-1111-1111-111111111111'$$,
  'Renaming an item the owner has not seen gives them no timer for it'
);

select results_eq(
  $$select title from public.rename_item('c0000000-0000-0000-0000-000000000004', 'Hall runner')$$,
  $$values ('Hall runner'::text)$$,
  'The owner renames an item whose adder deleted their account'
);

-- Members who may not rename
select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000002', 'Mine now')$$,
  'P0001',
  'rename not allowed',
  'Another member cannot rename an item they did not add'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000003', 'Mine now')$$,
  'P0001',
  'rename not allowed',
  'A member cannot rename an item the owner added'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000004', 'Mine now')$$,
  'P0001',
  'rename not allowed',
  'Only the owner can rename an item whose adder deleted their account'
);

-- Items the caller has let go
select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000005', 'Tall stool')$$,
  'P0001',
  'item not found',
  'An item the caller let go cannot be renamed'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000006', 'Long bench')$$,
  'P0001',
  'item not found',
  'An item past its timer cannot be renamed, even before the expiry job runs'
);

-- People outside the space
select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000002', 'Mine now')$$,
  'P0001',
  'item not found',
  'An outsider cannot rename an item, and is told only that it was not found'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-00000000dead', 'Mine now')$$,
  'P0001',
  'item not found',
  'An unknown item gives the same answer'
);

select tests.authenticate_as('55555555-5555-5555-5555-555555555555');

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000007', 'Mine now')$$,
  'P0001',
  'item not found',
  'An adder who left the space can no longer rename what they added'
);

-- Titles
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000001', E'  \t\n ')$$,
  'P0001',
  'invalid title',
  'A blank title is refused'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000001', null)$$,
  'P0001',
  'invalid title',
  'A missing title is refused'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000001', repeat('a', 501))$$,
  'P0001',
  'invalid title',
  'A title over 500 characters is refused'
);

select results_eq(
  $$select char_length(title) from public.rename_item('c0000000-0000-0000-0000-000000000001', repeat('a', 500))$$,
  $$values (500)$$,
  'A title of 500 characters is kept'
);

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-00000000dead', '   ')$$,
  'P0001',
  'invalid title',
  'The title is checked before the item, so a bad title reveals nothing about it'
);

-- Grants
select tests.become_anon();

select throws_ok(
  $$select public.rename_item('c0000000-0000-0000-0000-000000000001', 'Otter')$$,
  '42501',
  null,
  'Signed-out visitors cannot rename items'
);

reset role;

select ok(
  has_function_privilege('authenticated', 'public.rename_item(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.rename_item(uuid, text)', 'execute'),
  'Only signed-in users can execute rename_item'
);

select is_empty(
  $$select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'items' and column_name = 'title'
      and grantee in ('anon', 'authenticated') and privilege_type = 'UPDATE'$$,
  'Clients still cannot update item titles directly'
);

select * from finish();
rollback;
