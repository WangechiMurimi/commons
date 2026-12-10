begin;
select plan(3);

select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select isnt_empty(
  'select key from public.app_config',
  'Signed-in users can read the limits'
);

select throws_ok(
  $$update public.app_config set value = 1000 where key = 'personal_capacity'$$,
  '42501',
  null,
  'Users cannot change the limits'
);

select tests.become_anon();

select throws_ok(
  'select key from public.app_config',
  '42501',
  null,
  'Signed-out visitors cannot read the limits'
);

select * from finish();
rollback;
