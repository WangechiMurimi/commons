begin;
select plan(24);

-- alice owns Animals (personal) and Furniture (shared, bob is a member).
-- carol is an outsider. The shelf holds one item and personal spaces two, so
-- both limits are reachable.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

update public.app_config set value = 1 where key = 'in_progress_shelf_slots';
update public.app_config set value = 2 where key = 'personal_capacity';

insert into public.items (id, space_id, url, normalized_url, added_by) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/cat', 'https://example.com/cat', '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/dog', 'https://example.com/dog', '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/chair', 'https://example.com/chair', '11111111-1111-1111-1111-111111111111'),
  ('c0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/owl', 'https://example.com/owl', '11111111-1111-1111-1111-111111111111');

insert into public.member_item_state (item_id, user_id, expires_at) values
  ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', now() + interval '10 days'),
  ('c0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', now() + interval '10 days'),
  ('c0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', now() + interval '10 days'),
  ('c0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', now() + interval '10 days');

-- Release
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  $$select deleted_reason::text, deleted_at = now()
    from public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  $$values ('released', true)$$,
  'Releasing an item moves it to Recently Deleted'
);

select throws_ok(
  $$select public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'item not found',
  'An item already let go cannot be released again'
);

-- Not finished
select results_eq(
  $$select status::text, stop_point, not_finished_bonus_used
    from public.mark_item_not_finished('c0000000-0000-0000-0000-000000000002', '  At 4:20  ')$$,
  $$values ('in_progress', 'At 4:20', true)$$,
  'Marking an item not finished shelves it with where the member stopped'
);

select is(
  (select expires_at from public.member_item_state where item_id = 'c0000000-0000-0000-0000-000000000002'),
  now() + interval '40 days',
  'Marking an item not finished adds a month to its timer'
);

select results_eq(
  $$select stop_point, expires_at = now() + interval '40 days'
    from public.mark_item_not_finished('c0000000-0000-0000-0000-000000000002', 'At 5:00')$$,
  $$values ('At 5:00', true)$$,
  'Marking it again updates the stop point without another month'
);

-- Restore a released item
select results_eq(
  $$select status::text, deleted_at, deleted_reason::text, expires_at = now() + interval '10 days'
    from public.restore_item('c0000000-0000-0000-0000-000000000001')$$,
  $$values ('unopened', null::timestamptz, null::text, true)$$,
  'A released item returns to the deck with its timer unchanged'
);

select throws_ok(
  $$select public.mark_item_not_finished('c0000000-0000-0000-0000-000000000001', 'Halfway')$$,
  'P0001',
  'shelf full',
  'An item cannot go on a full shelf'
);

-- Swap
select results_eq(
  $$select status::text, stop_point, swap_bonus_used
    from public.set_item_back('c0000000-0000-0000-0000-000000000002')$$,
  $$values ('unopened', null::text, true)$$,
  'Setting an item back returns it to the deck without its stop point'
);

select is(
  (select expires_at from public.member_item_state where item_id = 'c0000000-0000-0000-0000-000000000002'),
  now() + interval '55 days',
  'Setting an item back adds 15 days'
);

select throws_ok(
  $$select public.set_item_back('c0000000-0000-0000-0000-000000000002')$$,
  'P0001',
  'item not found',
  'Only an item on the shelf can be set back'
);

select is(
  (select expires_at from public.mark_item_not_finished('c0000000-0000-0000-0000-000000000002', 'Again')),
  now() + interval '55 days',
  'The not-finished month is given once per item'
);

select is(
  (select expires_at from public.set_item_back('c0000000-0000-0000-0000-000000000002')),
  now() + interval '55 days',
  'The swap bonus is given once per item'
);

-- Finish
select results_eq(
  $$select status::text, deleted_reason::text, stop_point
    from public.finish_item('c0000000-0000-0000-0000-000000000002')$$,
  $$values ('finished', 'finished', null::text)$$,
  'Finishing an item moves it to Recently Deleted'
);

-- Capacity: cat and owl fill alice's two personal slots
reset role;
insert into public.member_item_state (item_id, user_id, expires_at)
values ('c0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', now() + interval '10 days');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.restore_item('c0000000-0000-0000-0000-000000000002')$$,
  'P0001',
  'space full',
  'An item cannot be restored into a full space'
);

-- Restoring an expired item (ADR 0018)
reset role;
update public.member_item_state
set deleted_at = now(), deleted_reason = 'expired', expires_at = now()
where item_id = 'c0000000-0000-0000-0000-000000000004';
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.restore_item('c0000000-0000-0000-0000-000000000004')$$,
  'P0001',
  'restore not allowed',
  'An expired item needs a restore length'
);

select results_eq(
  $$select status::text, expires_at = now() + interval '7 days', restore_days_used
    from public.restore_item('c0000000-0000-0000-0000-000000000004', 7)$$,
  $$values ('unopened', true, 7)$$,
  'Restoring an expired item for 7 days spends 7 of its 14'
);

reset role;
update public.member_item_state
set deleted_at = now(), deleted_reason = 'expired'
where item_id = 'c0000000-0000-0000-0000-000000000004';
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.restore_item('c0000000-0000-0000-0000-000000000004', 14)$$,
  'P0001',
  'restore not allowed',
  'A restore cannot spend more than the allowance left'
);

select is(
  (select restore_days_used from public.restore_item('c0000000-0000-0000-0000-000000000004', 7)),
  14,
  'The second 7 days spend the rest of the allowance'
);

-- Per-member progress in a shared space (ADR 0009)
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is(
  (select stop_point from public.mark_item_not_finished('c0000000-0000-0000-0000-000000000003', '')),
  'Partway through',
  'A blank stop point is saved as "Partway through"'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select is(
  (select status::text from public.member_item_state where item_id = 'c0000000-0000-0000-0000-000000000003'),
  'unopened',
  'One member shelving an item leaves another member''s progress alone'
);

-- A deleted space, and an item past its 30 days in Recently Deleted
update public.spaces set deleted_at = now() where id = 'f0000000-0000-0000-0000-000000000001';

select throws_ok(
  $$select public.restore_item('c0000000-0000-0000-0000-000000000003')$$,
  'P0001',
  'space deleted',
  'An item whose space was deleted stays in Recently Deleted'
);

reset role;
update public.member_item_state
set deleted_at = now() - interval '31 days'
where item_id = 'c0000000-0000-0000-0000-000000000002';
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.restore_item('c0000000-0000-0000-0000-000000000002')$$,
  'P0001',
  'item not found',
  'An item past its 30 days cannot be restored'
);

-- Outsiders and signed-out visitors
select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'item not found',
  'Outsiders get the same error as for an unknown item'
);

select tests.become_anon();

select throws_ok(
  $$select public.release_item('c0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Signed-out visitors cannot change items'
);

select * from finish();
rollback;
