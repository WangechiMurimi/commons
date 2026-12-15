begin;
select plan(19);

-- alice owns Furniture (shared). bob joined before the items were saved; dave
-- joined after. carol is an outsider. Only alice has rows: bob and dave haven't
-- seen anything yet.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');
select tests.create_user('44444444-4444-4444-4444-444444444444', 'dave@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('f0000000-0000-0000-0000-000000000002', 'Lamps', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', now() - interval '20 days');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', now() - interval '5 days');
select tests.add_member('f0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', now() - interval '20 days');

insert into public.items (id, space_id, url, normalized_url, added_by, created_at) values
  ('c0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/chair', 'https://example.com/chair', '11111111-1111-1111-1111-111111111111', now() - interval '10 days'),
  ('c0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/table', 'https://example.com/table', '11111111-1111-1111-1111-111111111111', now() - interval '10 days'),
  ('c0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/stool', 'https://example.com/stool', '11111111-1111-1111-1111-111111111111', now() - interval '10 days'),
  ('c0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000002',
   'https://example.com/lamp', 'https://example.com/lamp', '11111111-1111-1111-1111-111111111111', now() - interval '10 days');

insert into public.member_item_state (item_id, user_id, status, stop_point, expires_at, opened_at) values
  ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'in_progress', 'Halfway', now() + interval '40 days', now()),
  ('c0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'unopened', null, now() + interval '80 days', null),
  ('c0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'unopened', null, now() + interval '80 days', null),
  ('c0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'unopened', null, now() + interval '80 days', null);

-- Listing
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  $$select item_id, status::text, stop_point, expires_at
    from public.list_items(now() - interval '30 days')
    where item_id = 'c0000000-0000-0000-0000-000000000001'$$,
  $$values ('c0000000-0000-0000-0000-000000000001'::uuid, 'in_progress', 'Halfway', now() + interval '40 days')$$,
  'A member with a row sees their own progress'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  $$select status::text, stop_point, opened_at, deleted_at, expires_at,
      swap_bonus_used, not_finished_bonus_used, restore_days_used
    from public.list_items(now() - interval '30 days')
    where item_id = 'c0000000-0000-0000-0000-000000000001'$$,
  $$values ('unopened', null::text, null::timestamptz, null::timestamptz,
      now() - interval '10 days' + interval '90 days', false, false, 0)$$,
  'An item another member saved is waiting for a member who has not seen it, with its timer from when it was saved'
);

select is(
  (select count(*)::integer from public.list_items(now() - interval '30 days')),
  4,
  'A member lists the unseen items of every space they belong to'
);

select results_eq(
  $$select item_id from public.list_items(now() - interval '30 days', 'c0000000-0000-0000-0000-000000000002')$$,
  $$values ('c0000000-0000-0000-0000-000000000002'::uuid)$$,
  'list_items can read one item'
);

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select is(
  (select expires_at from public.list_items(now() - interval '30 days')
    where item_id = 'c0000000-0000-0000-0000-000000000001'),
  now() - interval '5 days' + interval '90 days',
  'For a member who joined after the item was saved, the timer starts when they joined'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select is_empty(
  $$select * from public.list_items(now() - interval '30 days')$$,
  'An outsider lists nothing from a space they are not in'
);

-- Acting on an unseen item
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  $$select user_id, deleted_reason::text, expires_at
    from public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  $$values ('22222222-2222-2222-2222-222222222222'::uuid, 'released', now() - interval '10 days' + interval '90 days')$$,
  'Releasing an unseen item gives the member a row with the timer they were shown'
);

select results_eq(
  $$select status::text, deleted_at from public.list_items(now() - interval '30 days')
    where item_id = 'c0000000-0000-0000-0000-000000000001'$$,
  $$values ('unopened', now())$$,
  'The released item shows in the member''s Let go'
);

select is_empty(
  $$select * from public.list_items(now(), 'c0000000-0000-0000-0000-000000000001')$$,
  'Let go rows deleted before the cutoff are left out'
);

select results_eq(
  $$select deleted_reason::text from public.finish_item('c0000000-0000-0000-0000-000000000002')$$,
  $$values ('finished')$$,
  'A member can finish an item they have not seen'
);

select results_eq(
  $$select status::text, stop_point, expires_at, not_finished_bonus_used
    from public.mark_item_not_finished('c0000000-0000-0000-0000-000000000003', 'At the legs')$$,
  $$values ('in_progress', 'At the legs', now() - interval '10 days' + interval '90 days' + interval '30 days', true)$$,
  'A member can put an unseen item on their shelf, with the extra month'
);

reset role;

select results_eq(
  $$select user_id, status::text, deleted_at
    from public.member_item_state
    where item_id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')
      and user_id = '11111111-1111-1111-1111-111111111111'
    order by item_id$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 'in_progress', null::timestamptz),
           ('11111111-1111-1111-1111-111111111111'::uuid, 'unopened', null::timestamptz)$$,
  'Another member''s progress is unchanged'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.release_item('c0000000-0000-0000-0000-000000000004')$$,
  'P0001',
  'item not found',
  'An outsider still cannot act on an item'
);

reset role;

select is_empty(
  $$select * from public.member_item_state where user_id = '33333333-3333-3333-3333-333333333333'$$,
  'An outsider''s failed call leaves no row behind'
);

-- Capacity: an unseen item still takes a slot in a shared space.
update public.app_config set value = 1 where key = 'shared_space_capacity';

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select public.release_item('c0000000-0000-0000-0000-000000000004');

select throws_ok(
  $$select * from public.save_item('f0000000-0000-0000-0000-000000000002', 'https://example.com/rug', 'https://example.com/rug')$$,
  'P0001',
  'space full',
  'An item a member has not seen yet still counts toward the shared space''s limit'
);

select results_eq(
  $$select outcome from public.save_item('f0000000-0000-0000-0000-000000000002', 'https://example.com/lamp', 'https://example.com/lamp')$$,
  $$values ('revisited')$$,
  'Saving it again takes no new slot while another member has not seen it'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select public.release_item('c0000000-0000-0000-0000-000000000004');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select public.release_item('c0000000-0000-0000-0000-000000000004');

select results_eq(
  $$select outcome from public.save_item('f0000000-0000-0000-0000-000000000002', 'https://example.com/rug', 'https://example.com/rug')$$,
  $$values ('saved')$$,
  'Once every member has let it go, the slot is free'
);

-- A deleted space: unseen items never reached the member, so they are not in Let go.
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select public.delete_space('f0000000-0000-0000-0000-000000000001');

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select is_empty(
  $$select * from public.list_items(now() - interval '30 days')$$,
  'Unseen items of a deleted space are not listed'
);

select throws_ok(
  $$select public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'item not found',
  'Nor can they be acted on'
);

select * from finish();
rollback;
