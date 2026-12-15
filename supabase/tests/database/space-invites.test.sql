begin;
select plan(20);

-- alice owns Furniture (shared, bob is a member) and Animals (personal).
-- carol and dave are outsiders.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');
select tests.create_user('44444444-4444-4444-4444-444444444444', 'dave@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

-- Creating
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select set_config('tests.token', token, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');

select ok(
  length(current_setting('tests.token')) >= 40,
  'Owners get a long random invite token'
);

select is(
  (select expires_at from public.space_invites),
  now() + interval '7 days',
  'Invites expire after 7 days'
);

select is(
  (select count(*)::int from public.space_invites
   where token_hash = sha256(convert_to(current_setting('tests.token'), 'UTF8'))),
  1,
  'Only a hash of the token is stored'
);

select throws_ok(
  $$select public.create_invite('a0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Personal spaces cannot take invites'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.create_invite('f0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Only the owner can invite'
);

select is_empty('select id from public.space_invites', 'Members cannot see invites');

-- Accepting
select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select results_eq(
  $$select space_name, owner_name from public.preview_invite(current_setting('tests.token'))$$,
  $$values ('Furniture', 'alice')$$,
  'Invitees see the space and its owner before accepting'
);

select is(
  public.accept_invite(current_setting('tests.token')),
  'f0000000-0000-0000-0000-000000000001'::uuid,
  'Accepting an invite returns the space'
);

select results_eq(
  $$select role::text from public.space_members
    where space_id = 'f0000000-0000-0000-0000-000000000001'
      and user_id = '33333333-3333-3333-3333-333333333333'$$,
  $$values ('member')$$,
  'Accepting makes the invitee a member'
);

-- Every failure gives the same error
select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.token'))$$,
  'P0001',
  'invalid invite',
  'A used link cannot be used again'
);

select throws_ok(
  $$select public.accept_invite('not-a-real-token')$$,
  'P0001',
  'invalid invite',
  'An unknown link gives the same error'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select set_config('tests.expired_token', token, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');
select set_config('tests.revoked_token', token, true),
       set_config('tests.revoked_invite_id', invite_id::text, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');
select set_config('tests.member_token', token, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');

reset role;
update public.space_invites set expires_at = now() - interval '1 minute'
where token_hash = sha256(convert_to(current_setting('tests.expired_token'), 'UTF8'));

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.expired_token'))$$,
  'P0001',
  'invalid invite',
  'An expired link gives the same error'
);

-- Revoking
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.revoke_invite(current_setting('tests.revoked_invite_id')::uuid)$$,
  'P0002',
  null,
  'Only the owner can revoke an invite'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select lives_ok(
  $$select public.revoke_invite(current_setting('tests.revoked_invite_id')::uuid)$$,
  'Owners can revoke an invite'
);

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.revoked_token'))$$,
  'P0001',
  'invalid invite',
  'A revoked link gives the same error'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.member_token'))$$,
  '23505',
  'already a member',
  'Existing members cannot use an invite, and are told they are in already'
);

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select * from public.preview_invite('not-a-real-token')$$,
  'P0001',
  'invalid invite',
  'Previewing an unknown link gives the same error'
);

-- A space deleted after its invite was made
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select set_config('tests.deleted_space_token', token, true)
from public.create_invite('f0000000-0000-0000-0000-000000000001');
select public.delete_space('f0000000-0000-0000-0000-000000000001');

select throws_ok(
  $$select public.create_invite('f0000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'Owners cannot invite people into a deleted space'
);

select tests.authenticate_as('44444444-4444-4444-4444-444444444444');

select throws_ok(
  $$select public.accept_invite(current_setting('tests.deleted_space_token'))$$,
  'P0001',
  'invalid invite',
  'An invite to a deleted space gives the same error'
);

select tests.become_anon();

select throws_ok(
  $$select public.accept_invite('not-a-real-token')$$,
  '42501',
  null,
  'Signed-out visitors cannot accept invites'
);

select * from finish();
rollback;
