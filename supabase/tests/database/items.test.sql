begin;
select plan(26);

-- Furniture is shared by alice (owner), bob and carol. Animals is alice's
-- personal space. carol saved the chair; alice saved the cat.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333');

insert into public.items (id, space_id, url, normalized_url, title, added_by) values
  ('c0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   'https://example.com/chair', 'https://example.com/chair', 'Chair', '33333333-3333-3333-3333-333333333333'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   'https://example.com/cat', 'https://example.com/cat', 'Cat', '11111111-1111-1111-1111-111111111111');

insert into public.member_item_state (item_id, user_id, expires_at) values
  ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', now() + interval '3 months'),
  ('c0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', now() + interval '3 months'),
  ('c0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', now() + interval '3 months'),
  ('c0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', now() + interval '3 months');

-- As a member
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  'select id from public.items',
  $$values ('c0000000-0000-0000-0000-000000000001'::uuid)$$,
  'Members see only the items in their spaces'
);

select results_eq(
  'select user_id from public.member_item_state',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'Members see only their own progress'
);

select isnt_empty(
  $$update public.member_item_state set note = 'Stopped at 12:30'
    where item_id = 'c0000000-0000-0000-0000-000000000001'
      and user_id = '22222222-2222-2222-2222-222222222222'
    returning item_id$$,
  'Members can edit their own item note'
);

select is_empty(
  $$update public.member_item_state set note = 'x'
    where user_id = '11111111-1111-1111-1111-111111111111' returning item_id$$,
  'Members cannot edit another member''s note'
);

select throws_ok(
  $$update public.member_item_state set note = repeat('a', 2001)
    where item_id = 'c0000000-0000-0000-0000-000000000001'
      and user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514',
  null,
  'Item notes over 2,000 characters are rejected'
);

select lives_ok(
  $$update public.member_item_state set note = null
    where item_id = 'c0000000-0000-0000-0000-000000000001'
      and user_id = '22222222-2222-2222-2222-222222222222'$$,
  'Members can clear their own item note'
);

select is(
  (select note from public.member_item_state
   where item_id = 'c0000000-0000-0000-0000-000000000001'),
  null,
  'A cleared note is stored as no note'
);

select throws_ok(
  $$update public.member_item_state set expires_at = now() + interval '10 years'
    where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'Members cannot change their own timer directly'
);

select throws_ok(
  $$update public.member_item_state set restore_days_used = 0, swap_bonus_used = false
    where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'Members cannot reset their bonuses or restore allowance directly'
);

select throws_ok(
  $$update public.member_item_state set deleted_at = null, deleted_reason = null
    where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'Members cannot move their own items in or out of Recently Deleted directly'
);

select throws_ok(
  $$insert into public.items (space_id, url, normalized_url)
    values ('f0000000-0000-0000-0000-000000000001', 'https://example.com/x', 'https://example.com/x')$$,
  '42501',
  null,
  'Items cannot be inserted directly'
);

select tests.become_anon();

select throws_ok(
  'select id from public.items',
  '42501',
  null,
  'Signed-out visitors cannot read items'
);

-- carol leaves the space she saved the chair to
select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select isnt_empty(
  $$delete from public.space_members
    where space_id = 'f0000000-0000-0000-0000-000000000001'
      and user_id = '33333333-3333-3333-3333-333333333333'
    returning user_id$$,
  'carol leaves Furniture'
);

reset role;

select is_empty(
  $$select 1 from public.member_item_state
    where user_id = '33333333-3333-3333-3333-333333333333'$$,
  'Leaving a space removes the member''s progress in it'
);

select isnt_empty(
  $$select 1 from public.items where id = 'c0000000-0000-0000-0000-000000000001'$$,
  'Items a member added stay after they leave'
);

select is(
  (select added_by from public.items where id = 'c0000000-0000-0000-0000-000000000001'),
  '33333333-3333-3333-3333-333333333333'::uuid,
  'Leaving a space keeps added_by on the items the member added'
);

-- The UI shows "Former member": bob can no longer read carol's profile
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is_empty(
  $$select 1 from public.profiles where id = '33333333-3333-3333-3333-333333333333'$$,
  'Members cannot read the profile of someone who left'
);

reset role;

-- Constraints
select throws_ok(
  $$insert into public.items (space_id, url, normalized_url)
    values ('f0000000-0000-0000-0000-000000000001', 'https://example.com/chair', 'https://example.com/chair')$$,
  '23505',
  null,
  'The same link cannot be saved twice in one space'
);

select lives_ok(
  $$insert into public.items (space_id, url, normalized_url)
    values ('a0000000-0000-0000-0000-000000000001', 'https://example.com/chair', 'https://example.com/chair')$$,
  'The same link can be saved in another space'
);

select throws_ok(
  $$insert into public.items (space_id, url, normalized_url)
    values ('a0000000-0000-0000-0000-000000000001', 'javascript:alert(1)', 'javascript:alert(1)')$$,
  '23514',
  null,
  'Only http and https links are stored'
);

select throws_ok(
  $$update public.member_item_state set deleted_at = now()
    where item_id = 'c0000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'An item in Recently Deleted needs a reason'
);

select throws_ok(
  $$update public.member_item_state set stop_point = 'At 4:20'
    where item_id = 'c0000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'Only an item on the shelf has a stop point'
);

select throws_ok(
  $$update public.items set kind = 'podcast'
    where id = 'c0000000-0000-0000-0000-000000000002'$$,
  '22P02',
  null,
  'An item is a video, visual, audio or article'
);

-- Deleting a space
update public.member_item_state
set deleted_at = now() - interval '1 day', deleted_reason = 'finished'
where item_id = 'c0000000-0000-0000-0000-000000000001'
  and user_id = '22222222-2222-2222-2222-222222222222';

update public.member_item_state
set status = 'in_progress', stop_point = 'Stopped at sanding'
where item_id = 'c0000000-0000-0000-0000-000000000001'
  and user_id = '11111111-1111-1111-1111-111111111111';

update public.spaces set deleted_at = now()
where id = 'f0000000-0000-0000-0000-000000000001';

select results_eq(
  $$select user_id, deleted_reason::text from public.member_item_state
    where item_id = 'c0000000-0000-0000-0000-000000000001' order by user_id$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 'space_deleted'),
           ('22222222-2222-2222-2222-222222222222'::uuid, 'finished')$$,
  'Deleting a space moves active items to Recently Deleted and leaves finished ones alone'
);

select is(
  (select stop_point from public.member_item_state
   where item_id = 'c0000000-0000-0000-0000-000000000001'
     and user_id = '11111111-1111-1111-1111-111111111111'),
  null,
  'Deleting a space takes its items off the shelf'
);

-- Account deletion
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';

select is(
  (select added_by from public.items where id = 'c0000000-0000-0000-0000-000000000001'),
  null::uuid,
  'Deleting an account keeps the items they added and clears added_by'
);

select * from finish();
rollback;
