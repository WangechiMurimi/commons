begin;
select plan(10);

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

select results_eq(
  $$select notify_expiring, notify_shelf, notify_let_go, photo_path, cover_path
    from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (true, false, false, null::text, null::text)$$,
  'A new profile notifies about expiring items only and has no images'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select isnt_empty(
  $$update public.profiles
    set photo_path = '11111111-1111-1111-1111-111111111111/photo.jpg',
        notify_shelf = true
    where id = '11111111-1111-1111-1111-111111111111' returning id$$,
  'Users can set their photo and notification switches'
);

select throws_ok(
  $$update public.profiles
    set cover_path = '22222222-2222-2222-2222-222222222222/cover.jpg'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514',
  null,
  'A profile image must live in the user''s own folder'
);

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
