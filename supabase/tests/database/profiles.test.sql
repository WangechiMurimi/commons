begin;
select plan(7);

-- alice and bob share no space.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');

select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'alice',
  'Signing up creates a profile with the display name'
);

select is(
  (select time_zone from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'UTC',
  'Time zone defaults to UTC'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  'select id from public.profiles',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'Users who share no space see only their own profile'
);

select isnt_empty(
  $$update public.profiles set display_name = 'Alice B'
    where id = '11111111-1111-1111-1111-111111111111' returning id$$,
  'Users can change their own display name'
);

select is_empty(
  $$update public.profiles set display_name = 'x'
    where id = '22222222-2222-2222-2222-222222222222' returning id$$,
  'Users cannot edit someone else''s profile'
);

select throws_ok(
  $$update public.profiles set time_zone = 'Mars/Olympus'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514',
  null,
  'An unknown time zone is rejected'
);

select tests.become_anon();

select throws_ok(
  'select id from public.profiles',
  '42501',
  null,
  'Signed-out visitors cannot read profiles'
);

select * from finish();
rollback;
