begin;
select plan(10);

-- alice owns Furniture (shared, bob is a member) and Animals (personal).
-- carol belongs to nothing.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

-- The detail of accept_invite's error, which throws_ok can't read. Made in
-- this transaction, so it goes when the file rolls back.
create function tests.accept_invite_detail(invite_token text)
returns text
language plpgsql
as $$
declare
  error_detail text;
begin
  perform public.accept_invite(invite_token);
  return null;
exception when unique_violation then
  get stacked diagnostics error_detail = pg_exception_detail;
  return error_detail;
end;
$$;

-- An existing member and a valid link (#145)
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select set_config('tests.token', token, true),
       set_config('tests.invite_id', invite_id::text, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is(
  tests.accept_invite_detail(current_setting('tests.token')),
  'f0000000-0000-0000-0000-000000000001',
  'A member who follows a valid link is told which space they are already in'
);

reset role;
select is(
  (select accepted_at from public.space_invites
   where id = current_setting('tests.invite_id')::uuid),
  null,
  'The link stays unused when a member follows it'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select is(
  public.accept_invite(current_setting('tests.token')),
  'f0000000-0000-0000-0000-000000000001'::uuid,
  'Someone else can still use the link'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.token'))$$,
  'P0001',
  'invalid invite',
  'A used link is invalid even for a member, so the link is checked first'
);

-- mark_space_opened
select is(
  public.mark_space_opened('f0000000-0000-0000-0000-000000000001'),
  null,
  'The first visit has no earlier one'
);

reset role;
update public.space_members set last_opened_at = '2026-12-01T09:00:00+00'
where space_id = 'f0000000-0000-0000-0000-000000000001'
  and user_id = '22222222-2222-2222-2222-222222222222';

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is(
  public.mark_space_opened('f0000000-0000-0000-0000-000000000001'),
  '2026-12-01T09:00:00+00'::timestamptz,
  'A visit answers the one before it'
);

select is(
  (select last_opened_at from public.space_members
   where space_id = 'f0000000-0000-0000-0000-000000000001'
     and user_id = '22222222-2222-2222-2222-222222222222'),
  now(),
  'A visit records the server time'
);

select is(
  (select last_opened_at from public.space_members
   where space_id = 'f0000000-0000-0000-0000-000000000001'
     and user_id = '11111111-1111-1111-1111-111111111111'),
  null,
  'A visit leaves other members alone'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.mark_space_opened('a0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Someone outside a space cannot mark it opened'
);

select tests.become_anon();

select throws_ok(
  $$select public.mark_space_opened('f0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Signed-out visitors cannot mark a space opened'
);

select * from finish();
rollback;
