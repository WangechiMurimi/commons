-- Invite links to shared spaces (SHR-1): owner only, single use, 7-day
-- expiry. Only a hash of each token is stored, so the table can't be used to
-- rebuild a link. See ADR 0015.

create table public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz
);

create index space_invites_space_id_idx on public.space_invites (space_id);

alter table public.space_invites enable row level security;

revoke all on public.space_invites from anon;
revoke insert, update, delete on public.space_invites from authenticated;

create policy "Owners read their spaces' invites"
  on public.space_invites for select to authenticated
  using (private.is_space_owner(space_id));

create function private.hash_invite_token(invite_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select sha256(convert_to(invite_token, 'UTF8'));
$$;

-- Every reason a link fails (unknown, used, expired, revoked, deleted space)
-- raises the same error, so responses reveal nothing about which links exist.
create function private.find_valid_invite(invite_token text)
returns public.space_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.space_invites;
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select i.* into invite
  from public.space_invites i
  join public.spaces s on s.id = i.space_id
  where i.token_hash = private.hash_invite_token(invite_token)
    and i.revoked_at is null
    and i.accepted_at is null
    and i.expires_at > now()
    and s.deleted_at is null
  for update of i;

  if not found then
    raise exception 'invalid invite';
  end if;

  return invite;
end;
$$;

revoke execute on function private.find_valid_invite(text) from public;

create function public.create_invite(target_space_id uuid)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  new_token text := rtrim(
    translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'),
    '='
  );
begin
  if not private.is_space_owner(target_space_id) or not exists (
    select 1 from public.spaces
    where id = target_space_id and kind = 'shared' and deleted_at is null
  ) then
    raise exception 'only the owner of a shared space can invite'
      using errcode = 'insufficient_privilege';
  end if;

  return query
    insert into public.space_invites (space_id, created_by, token_hash, expires_at)
    values (
      target_space_id,
      (select auth.uid()),
      private.hash_invite_token(new_token),
      now() + interval '7 days'
    )
    returning space_invites.id, new_token, space_invites.expires_at;
end;
$$;

-- Lets the invitee see where the link leads before accepting.
create function public.preview_invite(invite_token text)
returns table (space_name text, owner_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.space_invites := private.find_valid_invite(invite_token);
begin
  return query
    select s.name, p.display_name
    from public.spaces s
    join public.space_members m on m.space_id = s.id and m.role = 'owner'
    join public.profiles p on p.id = m.user_id
    where s.id = invite.space_id;
end;
$$;

create function public.accept_invite(invite_token text)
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
    raise exception 'invalid invite';
  end if;

  update public.space_invites
  set accepted_by = (select auth.uid()), accepted_at = now()
  where id = invite.id;

  insert into public.space_members (space_id, user_id, role)
  values (invite.space_id, (select auth.uid()), 'member');

  return invite.space_id;
end;
$$;

create function public.revoke_invite(target_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.space_invites
  set revoked_at = now()
  where id = target_invite_id
    and revoked_at is null
    and accepted_at is null
    and private.is_space_owner(space_id);

  if not found then
    raise exception 'invite cannot be revoked' using errcode = 'no_data_found';
  end if;
end;
$$;

revoke execute on function public.create_invite(uuid) from public, anon;
revoke execute on function public.preview_invite(text) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.revoke_invite(uuid) from public, anon;
grant execute on function public.create_invite(uuid) to authenticated;
grant execute on function public.preview_invite(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.revoke_invite(uuid) to authenticated;
