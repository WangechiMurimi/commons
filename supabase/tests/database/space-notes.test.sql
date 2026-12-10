begin;
select plan(6);

-- Furniture is shared by alice (owner) and bob. carol is not a member.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

select is(
  (select body from public.space_notes where space_id = 'f0000000-0000-0000-0000-000000000001'),
  '',
  'Each new space gets an empty note'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select isnt_empty(
  $$update public.space_notes set body = 'Measure the hallway', version = 2
    where space_id = 'f0000000-0000-0000-0000-000000000001' and version = 1
    returning version$$,
  'Members can save the note with the next version'
);

select is_empty(
  $$update public.space_notes set body = 'stale', version = 2
    where space_id = 'f0000000-0000-0000-0000-000000000001' and version = 1
    returning version$$,
  'A save based on an older version changes nothing'
);

select throws_ok(
  $$update public.space_notes set version = 9
    where space_id = 'f0000000-0000-0000-0000-000000000001'$$,
  '40001',
  null,
  'The version must go up by exactly one'
);

reset role;

select is(
  (select updated_by from public.space_notes where space_id = 'f0000000-0000-0000-0000-000000000001'),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'The note records who saved it last'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select is_empty(
  'select space_id from public.space_notes',
  'Non-members cannot read the note'
);

select * from finish();
rollback;
