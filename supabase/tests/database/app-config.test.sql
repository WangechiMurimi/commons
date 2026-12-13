begin;
select plan(4);

select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');

-- The same numbers as src/features/items/rules.ts, so the front end and the
-- database agree on every countdown and limit.
select results_eq(
  'select key, value from public.app_config order by key',
  $$values
    ('expired_restore_allowance_days', 14),
    ('feed_post_cap', 5),
    ('in_progress_shelf_slots', 8),
    ('item_timer_days', 90),
    ('not_finished_extension_days', 30),
    ('personal_capacity', 30),
    ('recently_deleted_days', 30),
    ('shared_space_capacity', 30),
    ('swap_bonus_days', 15)$$,
  'The limits match the front end'
);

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
