begin;
select plan(24);

-- alice owns Furniture (shared) and Animals (personal). bob joins Furniture
-- after alice, carol after bob. dave belongs to nothing.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');
select tests.create_user('44444444-4444-4444-4444-444444444444', 'dave@example.test');
select tests.create_user('55555555-5555-5555-5555-555555555555', 'erin@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', now() + interval '1 hour');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', now() + interval '2 hours');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', now() + interval '3 hours');

-- As the owner
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select lives_ok(
  $$select public.create_space('Lamps', 'shared')$$,
  'Signed-in users can create a space'
);

select is(
  (select colour from public.spaces where name = 'Lamps'),
  'sage',
  'A space created without a colour takes the first one'
);

select is(
  (select colour from public.create_space('Birds', 'personal', 'heather')),
  'heather',
  'A space keeps the colour it was created with (ADR 0017)'
);

select throws_ok(
  $$select public.create_space('Fish', 'personal', 'teal')$$,
  '23514',
  null,
  'Only the six named colours are accepted'
);

select is(
  (select m.role::text from public.space_members m
   join public.spaces s on s.id = m.space_id
   where s.name = 'Lamps' and m.user_id = '11111111-1111-1111-1111-111111111111'),
  'owner',
  'The creator becomes the owner'
);

select results_eq(
  'select name from public.spaces order by name',
  $$values ('Animals'), ('Birds'), ('Furniture'), ('Lamps')$$,
  'Owners see their spaces'
);

select isnt_empty(
  $$update public.spaces set name = 'Home'
    where id = 'f0000000-0000-0000-0000-000000000001' returning id$$,
  'Owners can rename a space'
);

select throws_ok(
  $$update public.spaces set kind = 'personal'
    where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'A space''s kind cannot change'
);

select is_empty(
  $$delete from public.space_members
    where space_id = 'a0000000-0000-0000-0000-000000000001' returning user_id$$,
  'Owners cannot leave a personal space'
);

select isnt_empty(
  $$delete from public.space_members
    where space_id = 'f0000000-0000-0000-0000-000000000001'
      and user_id = '55555555-5555-5555-5555-555555555555'
    returning user_id$$,
  'Owners can remove a member from a shared space'
);

select throws_ok(
  $$update public.spaces set deleted_at = '2000-01-01'
    where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'Owners cannot set a space''s deletion time directly'
);

select public.delete_space((select id from public.spaces where name = 'Birds'));

select is(
  (select deleted_at from public.spaces where name = 'Birds'),
  now(),
  'Deleting a space always records the current time'
);

-- As a member
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  'select name from public.spaces order by name',
  $$values ('Home')$$,
  'Members see the shared spaces they belong to and no one else''s personal spaces'
);

select is_empty(
  $$update public.spaces set name = 'Mine'
    where id = 'f0000000-0000-0000-0000-000000000001' returning id$$,
  'Members cannot rename a space'
);

select throws_ok(
  $$select public.delete_space('f0000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'space not found',
  'Members cannot delete a space'
);

select results_eq(
  'select display_name from public.profiles order by display_name',
  $$values ('alice'), ('bob'), ('carol')$$,
  'Members can read co-members'' names'
);

select is_empty(
  $$delete from public.space_members
    where space_id = 'f0000000-0000-0000-0000-000000000001'
      and user_id = '11111111-1111-1111-1111-111111111111'
    returning user_id$$,
  'Members cannot remove the owner'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select isnt_empty(
  $$delete from public.space_members
    where space_id = 'f0000000-0000-0000-0000-000000000001'
      and user_id = '33333333-3333-3333-3333-333333333333'
    returning user_id$$,
  'Members can leave a shared space'
);

-- As outsiders
select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select is_empty('select id from public.spaces', 'Non-members see no spaces');

select tests.become_anon();

select throws_ok(
  $$select public.create_space('Lamps', 'shared')$$,
  '42501',
  null,
  'Signed-out visitors cannot create spaces'
);

-- Membership rules, checked as the database owner
reset role;

select throws_ok(
  $$insert into public.space_members (space_id, user_id)
    values ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222')$$,
  '23514',
  null,
  'A personal space cannot take a second member'
);

delete from public.space_members
where space_id = 'f0000000-0000-0000-0000-000000000001'
  and user_id = '11111111-1111-1111-1111-111111111111';

select is(
  (select user_id from public.space_members
   where space_id = 'f0000000-0000-0000-0000-000000000001' and role = 'owner'),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'When the owner leaves, the earliest remaining member becomes owner'
);

delete from public.space_members
where space_id = 'f0000000-0000-0000-0000-000000000001'
  and user_id = '22222222-2222-2222-2222-222222222222';

select ok(
  (select deleted_at is not null from public.spaces
   where id = 'f0000000-0000-0000-0000-000000000001'),
  'A shared space with no members left is soft-deleted'
);

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is_empty(
  $$select id from public.spaces where id = 'a0000000-0000-0000-0000-000000000001'$$,
  'Deleting an account deletes the user''s personal spaces'
);

select * from finish();
rollback;
