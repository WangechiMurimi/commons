-- Spaces and who belongs to them. A space's kind is fixed at creation, and the
-- owner is the member with role 'owner'. See ADR 0015.

create type public.space_kind as enum ('personal', 'shared');
create type public.member_role as enum ('owner', 'member');

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  kind public.space_kind not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  last_opened_at timestamptz,
  primary key (space_id, user_id)
);

create unique index space_members_one_owner_idx
  on public.space_members (space_id) where role = 'owner';
create index space_members_user_id_idx on public.space_members (user_id);

-- Membership checks run as definer so that policies on space_members can use
-- them without recursing into their own policy.
create function private.is_space_member(target_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members
    where space_id = target_space_id and user_id = (select auth.uid())
  );
$$;

create function private.is_space_owner(target_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members
    where space_id = target_space_id
      and user_id = (select auth.uid())
      and role = 'owner'
  );
$$;

create function private.shares_space_with(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.space_members mine
    join public.space_members theirs on theirs.space_id = mine.space_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = other_user_id
  );
$$;

create policy "Members read co-members' profiles"
  on public.profiles for select to authenticated
  using (private.shares_space_with(id));

-- spaces: created only through create_space, so the owner row always exists.
alter table public.spaces enable row level security;

revoke all on public.spaces from anon;
revoke insert, update, delete on public.spaces from authenticated;
grant update (name, deleted_at) on public.spaces to authenticated;

create policy "Members read their spaces"
  on public.spaces for select to authenticated
  using (private.is_space_member(id));

create policy "Owners rename and delete their spaces"
  on public.spaces for update to authenticated
  using (private.is_space_owner(id))
  with check (private.is_space_owner(id));

-- space_members: joined only through create_space and accept_invite.
alter table public.space_members enable row level security;

revoke all on public.space_members from anon;
revoke insert, update, delete on public.space_members from authenticated;
grant update (last_opened_at) on public.space_members to authenticated;
grant delete on public.space_members to authenticated;

create policy "Members read who is in their spaces"
  on public.space_members for select to authenticated
  using (private.is_space_member(space_id));

create policy "Members record when they last opened a space"
  on public.space_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A personal space is deleted, not left.
create policy "Members leave and owners remove members of shared spaces"
  on public.space_members for delete to authenticated
  using (
    exists (
      select 1 from public.spaces s
      where s.id = space_members.space_id and s.kind = 'shared'
    )
    and (
      user_id = (select auth.uid())
      or private.is_space_owner(space_id)
    )
  );

create function private.enforce_personal_space_single_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Lock the space so two concurrent inserts can't both pass the check.
  perform 1 from public.spaces
  where id = new.space_id and kind = 'personal'
  for update;

  if found and exists (
    select 1 from public.space_members where space_id = new.space_id
  ) then
    raise exception 'a personal space has exactly one member'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger enforce_personal_space_single_member
  before insert on public.space_members
  for each row execute function private.enforce_personal_space_single_member();

-- When an owner leaves or deletes their account, the earliest member takes
-- over. A space nobody is left in is deleted: at once if personal (the owner
-- deleted their account), after 30 days if shared.
create function private.handle_member_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed_space_kind public.space_kind;
  next_owner_id uuid;
begin
  select kind into removed_space_kind from public.spaces where id = old.space_id;
  if not found or old.role <> 'owner' then
    return null;
  end if;

  select user_id into next_owner_id
  from public.space_members
  where space_id = old.space_id
  order by joined_at, user_id
  limit 1;

  if next_owner_id is not null then
    update public.space_members set role = 'owner'
    where space_id = old.space_id and user_id = next_owner_id;
  elsif removed_space_kind = 'personal' then
    delete from public.spaces where id = old.space_id;
  else
    update public.spaces set deleted_at = now()
    where id = old.space_id and deleted_at is null;
  end if;

  return null;
end;
$$;

create trigger handle_member_removed
  after delete on public.space_members
  for each row execute function private.handle_member_removed();

create function public.create_space(space_name text, space_kind public.space_kind)
returns public.spaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  new_space public.spaces;
begin
  if current_user_id is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  insert into public.spaces (name, kind)
  values (btrim(space_name), space_kind)
  returning * into new_space;

  insert into public.space_members (space_id, user_id, role)
  values (new_space.id, current_user_id, 'owner');

  return new_space;
end;
$$;

revoke execute on function public.create_space(text, public.space_kind) from public, anon;
grant execute on function public.create_space(text, public.space_kind) to authenticated;
