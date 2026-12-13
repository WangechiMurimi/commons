begin;
select plan(20);

-- Furniture is shared by alice (owner) and bob. Animals is alice's personal
-- space; Recipes is bob's.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.create_space('b0000000-0000-0000-0000-000000000001', 'Recipes', 'personal', '22222222-2222-2222-2222-222222222222');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');
select tests.create_space('d0000000-0000-0000-0000-000000000001', 'Deleted', 'personal', '11111111-1111-1111-1111-111111111111');
update public.spaces set deleted_at = now() where id = 'd0000000-0000-0000-0000-000000000001';

-- Feeds
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select lives_ok(
  $$insert into public.feeds (id, user_id, space_id, url)
    values ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
            'a0000000-0000-0000-0000-000000000001', 'https://example.com/otters.xml')$$,
  'Users can route a feed to their own space'
);

select lives_ok(
  $$insert into public.feeds (id, user_id, space_id, url)
    values ('e0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
            'f0000000-0000-0000-0000-000000000001', 'https://example.com/chairs.xml')$$,
  'Users can route a feed to a shared space they belong to'
);

select throws_ok(
  $$insert into public.feeds (user_id, space_id, url)
    values ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000001',
            'https://example.com/bread.xml')$$,
  '42501',
  null,
  'Users cannot route a feed to a space they are not in'
);

select throws_ok(
  $$insert into public.feeds (user_id, space_id, url)
    values ('22222222-2222-2222-2222-222222222222', 'f0000000-0000-0000-0000-000000000001',
            'https://example.com/lamps.xml')$$,
  '42501',
  null,
  'Users cannot add a feed for someone else'
);

select throws_ok(
  $$insert into public.feeds (user_id, space_id, url)
    values ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001',
            'https://example.com/otters.xml')$$,
  '23505',
  null,
  'The same feed cannot be added to a space twice'
);

select throws_ok(
  $$insert into public.feeds (user_id, space_id, url, post_cap)
    values ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001',
            'https://example.com/flood.xml', 6)$$,
  '23514',
  null,
  'A feed cap cannot go above feed_post_cap (RSS-2)'
);

select isnt_empty(
  $$update public.feeds set post_cap = 3
    where id = 'e0000000-0000-0000-0000-000000000001' returning id$$,
  'Users can lower a feed''s cap'
);

select throws_ok(
  $$insert into public.feeds (user_id, space_id, url)
    values ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000001',
            'https://example.com/gone.xml')$$,
  'P0001',
  'space not found',
  'A feed cannot be routed into a deleted space'
);

select throws_ok(
  $$update public.feeds set user_id = '22222222-2222-2222-2222-222222222222'
    where id = 'e0000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'A feed cannot change owner'
);

select throws_ok(
  $$update public.feeds set space_id = 'b0000000-0000-0000-0000-000000000001'
    where id = 'e0000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'A feed cannot be moved to a space its owner is not in'
);

select isnt_empty(
  $$update public.feeds set post_cap = 3
    where id = 'e0000000-0000-0000-0000-000000000001' returning id$$,
  'Owners can change a feed''s post cap'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select lives_ok(
  $$insert into public.feeds (id, user_id, space_id, url)
    values ('e0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
            'f0000000-0000-0000-0000-000000000001', 'https://example.com/shelves.xml')$$,
  'Members can route their own feed to a shared space'
);

select results_eq(
  'select id from public.feeds',
  $$values ('e0000000-0000-0000-0000-000000000003'::uuid)$$,
  'Users see only their own feeds, even in a shared space'
);

-- Feed entries, written by the server's fetch job
reset role;

insert into public.feed_entries (id, feed_id, guid, url, title) values
  ('e1000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'otters-1', 'https://example.com/otters/1', 'Otters, part 1'),
  ('e1000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000003',
   'shelves-1', 'https://example.com/shelves/1', 'Shelves, part 1');

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  'select id from public.feed_entries',
  $$values ('e1000000-0000-0000-0000-000000000002'::uuid)$$,
  'Users see only the entries of their own feeds'
);

select throws_ok(
  $$insert into public.feed_entries (feed_id, guid, url)
    values ('e0000000-0000-0000-0000-000000000003', 'shelves-2', 'https://example.com/shelves/2')$$,
  '42501',
  null,
  'Clients cannot add feed entries'
);

reset role;

select throws_ok(
  $$insert into public.feed_entries (feed_id, guid, url)
    values ('e0000000-0000-0000-0000-000000000001', 'otters-1', 'https://example.com/otters/1')$$,
  '23505',
  null,
  'A post is queued only once per feed'
);

-- A delivered post stays delivered after its item goes, so it is never refilled
insert into public.items (id, space_id, url, normalized_url, added_by)
values ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        'https://example.com/otters/1', 'https://example.com/otters/1', '11111111-1111-1111-1111-111111111111');

update public.feed_entries
set item_id = 'c0000000-0000-0000-0000-000000000001', delivered_at = now()
where id = 'e1000000-0000-0000-0000-000000000001';

delete from public.items where id = 'c0000000-0000-0000-0000-000000000001';

select ok(
  (select item_id is null and delivered_at is not null from public.feed_entries
   where id = 'e1000000-0000-0000-0000-000000000001'),
  'A delivered post stays delivered after its item is deleted'
);

-- Leaving a space
delete from public.space_members
where space_id = 'f0000000-0000-0000-0000-000000000001'
  and user_id = '22222222-2222-2222-2222-222222222222';

select is_empty(
  $$select id from public.feeds where user_id = '22222222-2222-2222-2222-222222222222'$$,
  'Leaving a space removes the feeds you routed to it'
);

select isnt_empty(
  $$select id from public.feeds where id = 'e0000000-0000-0000-0000-000000000002'$$,
  'Other members'' feeds in that space stay'
);

select tests.become_anon();

select throws_ok(
  'select id from public.feeds',
  '42501',
  null,
  'Signed-out visitors cannot read feeds'
);

select * from finish();
rollback;
