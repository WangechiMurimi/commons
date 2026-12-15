begin;
select plan(35);

-- alice owns Animals and Birds (personal) and Furniture (shared, bob is a
-- member). carol is an outsider. Limits are lowered so capacity is reachable.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.create_space('b0000000-0000-0000-0000-000000000001', 'Birds', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('d0000000-0000-0000-0000-000000000001', 'Deleted', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

update public.spaces set deleted_at = now() where id = 'd0000000-0000-0000-0000-000000000001';
update public.app_config set value = 2 where key in ('personal_capacity', 'shared_space_capacity');

-- Saving
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select is(
  (select outcome from public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://www.youtube.com/watch?v=cat1',
    'https://youtube.com/watch?v=cat1',
    'youtube.com',
    '  Watch the ending  ',
    'Cat on a piano',
    'video',
    '3 min'
  )),
  'saved',
  'A new link is saved'
);

select results_eq(
  $$select url, normalized_url, source, added_by from public.items$$,
  $$values (
    'https://www.youtube.com/watch?v=cat1',
    'https://youtube.com/watch?v=cat1',
    'youtube.com',
    '11111111-1111-1111-1111-111111111111'::uuid
  )$$,
  'The item stores the link, its dedupe key, its source and who added it'
);

select results_eq(
  $$select title, kind::text, meta from public.items$$,
  $$values ('Cat on a piano', 'video', '3 min')$$,
  'The item stores the card''s title, kind and length'
);

select results_eq(
  $$select status::text, stop_point, swap_bonus_used, not_finished_bonus_used, restore_days_used
    from public.member_item_state$$,
  $$values ('unopened', null::text, false, false, 0)$$,
  'The saver gets an unopened row with no bonuses spent'
);

select is(
  (select body from public.space_notes where space_id = 'a0000000-0000-0000-0000-000000000001'),
  E'From "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nWatch the ending',
  'The trimmed note is added to the space note under the item''s title and link, without a name'
);

select is(
  (select expires_at from public.member_item_state),
  now() + interval '90 days',
  'The timer comes from item_timer_days'
);

select is(
  (select outcome from public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://youtu.be/cat1',
    'https://youtube.com/watch?v=cat1',
    'youtube.com',
    null
  )),
  'already_saved',
  'The same link in the same space is not saved twice'
);

select is(
  (select count(*)::int from public.items),
  1,
  'Saving a duplicate adds no item'
);

select is(
  (select body from public.space_notes where space_id = 'a0000000-0000-0000-0000-000000000001'),
  E'From "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nWatch the ending',
  'Saving a duplicate without a note leaves the space note as it was'
);

select is(
  (select outcome from public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://youtu.be/cat1',
    'https://youtube.com/watch?v=cat1',
    'youtube.com',
    '  Now for the soundtrack  '
  )),
  'already_saved',
  'A duplicate saved with a note is still already saved'
);

select is(
  (select body from public.space_notes where space_id = 'a0000000-0000-0000-0000-000000000001'),
  E'From "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nWatch the ending\n\nFrom "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nNow for the soundtrack',
  'A note given with a duplicate is added to the space note, under the first saver''s link'
);

select is(
  (select outcome from public.save_item(
    'b0000000-0000-0000-0000-000000000001',
    'https://example.com/robin',
    'https://example.com/robin',
    'example.com',
    '   '
  )),
  'saved',
  'A link can be saved to another personal space'
);

select results_eq(
  $$select title, kind::text, meta from public.items where normalized_url = 'https://example.com/robin'$$,
  $$values (null::text, 'article', null::text)$$,
  'Without metadata the item has no title and is an article'
);

select is(
  (select body from public.space_notes where space_id = 'b0000000-0000-0000-0000-000000000001'),
  '',
  'A blank note adds nothing to the space note'
);

-- Personal capacity is shared across personal spaces
select throws_ok(
  $$select public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://example.com/dog',
    'https://example.com/dog',
    'example.com',
    'Lost with the save'
  )$$,
  'P0001',
  'space full',
  'A save is rejected once personal spaces are full'
);

select is(
  (select body from public.space_notes where space_id = 'a0000000-0000-0000-0000-000000000001'),
  E'From "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nWatch the ending\n\nFrom "Cat on a piano" · https://www.youtube.com/watch?v=cat1\nNow for the soundtrack',
  'A rejected save adds no note'
);

select is(
  (select outcome from public.save_item(
    'b0000000-0000-0000-0000-000000000001',
    'https://example.com/robin',
    'https://example.com/robin',
    'example.com',
    null
  )),
  'already_saved',
  'A duplicate is reported even when spaces are full'
);

-- Revisits
reset role;
update public.member_item_state state
set status = 'in_progress',
    opened_at = now(),
    deleted_at = now(),
    deleted_reason = 'released',
    swap_bonus_used = true,
    not_finished_bonus_used = true,
    restore_days_used = 7
from public.items item
where item.id = state.item_id and item.normalized_url = 'https://youtube.com/watch?v=cat1';
update public.member_item_state set expires_at = now() + interval '1 day';
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select is(
  (select outcome from public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://youtu.be/cat1',
    'https://youtube.com/watch?v=cat1',
    'youtube.com',
    null
  )),
  'revisited',
  'Saving a released link again is a revisit'
);

select results_eq(
  $$select status::text, opened_at, deleted_at, deleted_reason::text
    from public.member_item_state state
    join public.items item on item.id = state.item_id
    where item.normalized_url = 'https://youtube.com/watch?v=cat1'$$,
  $$values ('unopened', null::timestamptz, null::timestamptz, null::text)$$,
  'A revisit leaves Recently Deleted as unopened'
);

select results_eq(
  $$select swap_bonus_used, not_finished_bonus_used, restore_days_used
    from public.member_item_state state
    join public.items item on item.id = state.item_id
    where item.normalized_url = 'https://youtube.com/watch?v=cat1'$$,
  $$values (false, false, 0)$$,
  'A revisit gives the bonuses and the restore allowance back (ADR 0018)'
);

select is(
  (select expires_at from public.member_item_state state
   join public.items item on item.id = state.item_id
   where item.normalized_url = 'https://youtube.com/watch?v=cat1'),
  now() + interval '90 days',
  'A revisit restarts the timer'
);

reset role;
update public.member_item_state
set deleted_at = now(), deleted_reason = 'finished'
where item_id = (select id from public.items where normalized_url = 'https://example.com/robin');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select is(
  (select outcome from public.save_item(
    'b0000000-0000-0000-0000-000000000001',
    'https://example.com/robin',
    'https://example.com/robin',
    'example.com',
    'Second look'
  )),
  'revisited',
  'Saving a finished link again is a revisit'
);

select is(
  (select body from public.space_notes where space_id = 'b0000000-0000-0000-0000-000000000001'),
  E'From "example.com" · https://example.com/robin\nSecond look',
  'A note given on a revisit is added to the space note, headed with the host when there is no title'
);

reset role;
update public.member_item_state
set deleted_at = now(), deleted_reason = 'expired'
where item_id = (select id from public.items where normalized_url = 'https://example.com/robin');
insert into public.items (id, space_id, url, normalized_url, added_by)
values ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        'https://example.com/cat2', 'https://example.com/cat2', '11111111-1111-1111-1111-111111111111');
insert into public.member_item_state (item_id, user_id, expires_at)
values ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', now() + interval '1 month');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.save_item(
    'b0000000-0000-0000-0000-000000000001',
    'https://example.com/robin',
    'https://example.com/robin',
    'example.com',
    null
  )$$,
  'P0001',
  'space full',
  'A revisit needs a free slot'
);

-- Shared spaces count an item while any member holds it
select is(
  (select outcome from public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/chair',
    'https://example.com/chair',
    'example.com',
    null
  )),
  'saved',
  'A member saves to a shared space without using personal slots'
);

select is(
  (select outcome from public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/table',
    'https://example.com/table',
    'example.com',
    null
  )),
  'saved',
  'A shared space fills to its own limit'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is(
  (select outcome from public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/chair?',
    'https://example.com/chair',
    'example.com',
    'For the hallway'
  )),
  'saved',
  'Another member saves a link already in the space, even when it is full'
);

select results_eq(
  $$select count(*)::int from public.items item
    where item.space_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values (2)$$,
  'The shared item is not duplicated'
);

select is(
  (select body from public.space_notes where space_id = 'f0000000-0000-0000-0000-000000000001'),
  E'From "example.com" · https://example.com/chair · bob\nFor the hallway',
  'In a shared space the header also names the writer'
);

select throws_ok(
  $$select public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/lamp',
    'https://example.com/lamp',
    'example.com',
    null
  )$$,
  'P0001',
  'space full',
  'A new link is rejected once the shared space is full'
);

reset role;
update public.member_item_state
set deleted_at = now(), deleted_reason = 'released'
where item_id = (select id from public.items where normalized_url = 'https://example.com/table');
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
-- bob hasn't seen the table, so it still holds a slot until he lets it go too.
select public.release_item((select id from public.items where normalized_url = 'https://example.com/table'));

select is(
  (select outcome from public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/lamp',
    'https://example.com/lamp',
    'example.com',
    null
  )),
  'saved',
  'An item no member holds frees its slot'
);

-- The note and the save are one: a note the space note can't take stops the
-- save, and the database keeps the 2,000-character limit on a capture note.
reset role;
update public.app_config set value = 10 where key = 'shared_space_capacity';
update public.space_notes
set body = repeat('a', 99990), version = version + 1
where space_id = 'f0000000-0000-0000-0000-000000000001';
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/rug',
    'https://example.com/rug',
    'example.com',
    'A note the space note has no room for'
  )$$,
  '23514',
  null,
  'A note that would take the space note past its limit stops the save'
);

select is_empty(
  $$select id from public.items where normalized_url = 'https://example.com/rug'$$,
  'and nothing is saved'
);

select throws_ok(
  $$select public.save_item(
    'f0000000-0000-0000-0000-000000000001',
    'https://example.com/rug',
    'https://example.com/rug',
    'example.com',
    repeat('a', 2001)
  )$$,
  '23514',
  'note too long',
  'A capture note over 2,000 characters is refused, even without the Edge Function'
);

-- Spaces the caller can't save to all give the same error
select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://example.com/x', 'https://example.com/x', 'example.com', null
  )$$,
  'P0001',
  'space not found',
  'Outsiders cannot save to a space'
);

select throws_ok(
  $$select public.save_item(
    '99999999-9999-9999-9999-999999999999',
    'https://example.com/x', 'https://example.com/x', 'example.com', null
  )$$,
  'P0001',
  'space not found',
  'An unknown space gives the same error'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.save_item(
    'd0000000-0000-0000-0000-000000000001',
    'https://example.com/x', 'https://example.com/x', 'example.com', null
  )$$,
  'P0001',
  'space not found',
  'A deleted space gives the same error'
);

select tests.become_anon();

select throws_ok(
  $$select public.save_item(
    'a0000000-0000-0000-0000-000000000001',
    'https://example.com/x', 'https://example.com/x', 'example.com', null
  )$$,
  '42501',
  null,
  'Signed-out visitors cannot save'
);

select * from finish();
rollback;
