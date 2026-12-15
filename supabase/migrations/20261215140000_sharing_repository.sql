-- What the Supabase sharing repository needs from the database (#145, SHR-1,
-- SHR-2).

-- accept_invite answered 'invalid invite' to an existing member too, so the
-- app couldn't send them to the space they are already in. The link is still
-- checked first (find_valid_invite), so only someone holding a working link
-- learns this, and only about their own membership. The exception rolls the
-- call back, so the link stays unused. The space id goes in the detail, which
-- the app reads by the error code.
create or replace function public.accept_invite(invite_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.space_invites := private.find_valid_invite(invite_token);
begin
  if exists (
    select 1 from public.space_members
    where space_id = invite.space_id and user_id = (select auth.uid())
  ) then
    raise exception 'already a member'
      using errcode = 'unique_violation', detail = invite.space_id::text;
  end if;

  update public.space_invites
  set accepted_by = (select auth.uid()), accepted_at = now()
  where id = invite.id;

  insert into public.space_members (space_id, user_id, role)
  values (invite.space_id, (select auth.uid()), 'member');

  return invite.space_id;
end;
$$;

-- Records a visit and answers the visit before it, which "new since you last
-- opened" counts from (SHR-2). One call, so two tabs can't both read the same
-- earlier visit, and the server's clock, so the time compares with when items
-- were saved. Runs as the caller: RLS lets them update only their own row.
create function public.mark_space_opened(target_space_id uuid)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  previous_opened_at timestamptz;
begin
  select last_opened_at into previous_opened_at
  from public.space_members
  where space_id = target_space_id and user_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'not a member' using errcode = 'insufficient_privilege';
  end if;

  update public.space_members
  set last_opened_at = now()
  where space_id = target_space_id and user_id = (select auth.uid());

  return previous_opened_at;
end;
$$;

revoke execute on function public.mark_space_opened(uuid) from public, anon;
grant execute on function public.mark_space_opened(uuid) to authenticated;
