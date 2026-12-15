-- Members of a shared space see the items other members add (SHR-2, SHR-3).
-- A member has no member_item_state row for an item until they first act on
-- it (ADR 0015), so the deck reads the caller's spaces' items left-joined to
-- their rows, and each lifecycle function creates the caller's row when it is
-- missing. Review of #127.

-- When an unseen item expires for one member: its timer starts when it reached
-- their deck, the later of when it was saved and when they joined the space,
-- so someone who joins late isn't handed items that are about to expire.
create function private.unseen_expires_at(item_created_at timestamptz, member_joined_at timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(item_created_at, member_joined_at)
    + make_interval(days => private.config_value('item_timer_days'));
$$;

-- Gives the caller their own row for an item in a live space they belong to,
-- with the timer the deck showed them. Does nothing when the row exists, the
-- item is unknown or the caller isn't a member, so the function that called it
-- still answers 'item not found' for those.
create function private.ensure_member_state(target_item_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.member_item_state (item_id, user_id, expires_at, created_at)
  select i.id, sm.user_id,
    private.unseen_expires_at(i.created_at, sm.joined_at),
    greatest(i.created_at, sm.joined_at)
  from public.items i
  join public.spaces s on s.id = i.space_id and s.deleted_at is null
  join public.space_members sm on sm.space_id = i.space_id and sm.user_id = (select auth.uid())
  where i.id = target_item_id
  on conflict (item_id, user_id) do nothing;
$$;

revoke execute on function private.unseen_expires_at(timestamptz, timestamptz) from public;
revoke execute on function private.ensure_member_state(uuid) from public;

-- The caller's items: their own rows, plus the items in their live spaces they
-- have no row for yet, shown as waiting. Let go rows deleted at or before
-- deleted_after are left out; the client passes its retention cutoff.
create function public.list_items(deleted_after timestamptz, target_item_id uuid default null)
returns table (
  item_id uuid,
  space_id uuid,
  url text,
  title text,
  source text,
  kind public.item_kind,
  meta text,
  excerpt text,
  status public.item_status,
  note text,
  stop_point text,
  expires_at timestamptz,
  opened_at timestamptz,
  deleted_at timestamptz,
  deleted_reason public.deleted_reason,
  created_at timestamptz,
  swap_bonus_used boolean,
  not_finished_bonus_used boolean,
  restore_days_used integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.space_id,
    i.url,
    i.title,
    i.source,
    i.kind,
    i.meta,
    i.excerpt,
    coalesce(m.status, 'unopened'),
    m.note,
    m.stop_point,
    coalesce(m.expires_at, private.unseen_expires_at(i.created_at, sm.joined_at)),
    m.opened_at,
    m.deleted_at,
    m.deleted_reason,
    coalesce(m.created_at, greatest(i.created_at, sm.joined_at)),
    coalesce(m.swap_bonus_used, false),
    coalesce(m.not_finished_bonus_used, false),
    coalesce(m.restore_days_used, 0)
  from public.items i
  join public.space_members sm on sm.space_id = i.space_id and sm.user_id = (select auth.uid())
  join public.spaces s on s.id = i.space_id
  left join public.member_item_state m on m.item_id = i.id and m.user_id = sm.user_id
  where (target_item_id is null or i.id = target_item_id)
    and case
      -- An unseen item in a deleted space never reached the member, and could
      -- not be restored, so it isn't shown in Let go.
      when m.item_id is null then s.deleted_at is null
      else m.deleted_at is null or m.deleted_at > deleted_after
    end;
$$;

revoke execute on function public.list_items(timestamptz, uuid) from public, anon;
grant execute on function public.list_items(timestamptz, uuid) to authenticated;

-- Capacity. An item a member hasn't seen is still in their deck, so in a
-- shared space it counts while any member holds it or hasn't seen it yet.
-- Personal spaces have one member, who always has a row, so they are unchanged.
create or replace function private.has_free_slot(target_kind public.space_kind, target_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case target_kind
    when 'personal' then (
      select count(*)
      from public.member_item_state m
      join public.items i on i.id = m.item_id
      join public.spaces s on s.id = i.space_id
      where m.user_id = (select auth.uid())
        and m.deleted_at is null
        and s.kind = 'personal'
    ) < private.config_value('personal_capacity')
    else (
      select count(*)
      from public.items i
      where i.space_id = target_space_id
        and exists (
          select 1
          from public.space_members sm
          left join public.member_item_state m on m.item_id = i.id and m.user_id = sm.user_id
          where sm.space_id = i.space_id
            and (m.item_id is null or m.deleted_at is null)
        )
    ) < private.config_value('shared_space_capacity')
  end;
$$;

create or replace function private.held_by_others(target_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.items i
    join public.space_members sm on sm.space_id = i.space_id
    left join public.member_item_state m on m.item_id = i.id and m.user_id = sm.user_id
    where i.id = target_item_id
      and sm.user_id <> (select auth.uid())
      and (m.item_id is null or m.deleted_at is null)
  );
$$;

-- The lifecycle functions a member can call on an item they haven't seen:
-- release, finish and not finished. Set back needs the item on the shelf and
-- restore needs it in Let go, so both already imply a row. Each body is as in
-- 20261213120100_item_lifecycle.sql, with the row ensured first.

create or replace function public.release_item(target_item_id uuid)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.member_item_state;
begin
  perform private.ensure_member_state(target_item_id);

  update public.member_item_state m
  set deleted_at = now(), deleted_reason = 'released', stop_point = null
  where m.item_id = target_item_id
    and m.user_id = (select auth.uid())
    and m.deleted_at is null
  returning * into result;

  if not found then
    raise exception 'item not found';
  end if;

  return result;
end;
$$;

create or replace function public.finish_item(target_item_id uuid)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.member_item_state;
begin
  perform private.ensure_member_state(target_item_id);

  update public.member_item_state m
  set status = 'finished',
      opened_at = coalesce(m.opened_at, now()),
      deleted_at = now(),
      deleted_reason = 'finished',
      stop_point = null
  where m.item_id = target_item_id
    and m.user_id = (select auth.uid())
    and m.deleted_at is null
  returning * into result;

  if not found then
    raise exception 'item not found';
  end if;

  return result;
end;
$$;

create or replace function public.mark_item_not_finished(target_item_id uuid, stopped_at text default null)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  mine public.member_item_state;
  target_space_id uuid;
  result public.member_item_state;
begin
  perform private.ensure_member_state(target_item_id);

  select m.* into mine
  from public.member_item_state m
  where m.item_id = target_item_id
    and m.user_id = current_user_id
    and m.deleted_at is null
  for update;

  if not found then
    raise exception 'item not found';
  end if;

  if mine.status <> 'in_progress' then
    select i.space_id into target_space_id from public.items i where i.id = target_item_id;

    -- The shelf is per member and per space; serialise this member's moves
    -- onto it so two at once can't both take the last slot.
    perform pg_advisory_xact_lock(hashtextextended(
      'shelf:' || current_user_id || ':' || target_space_id, 0
    ));

    if (
      select count(*)
      from public.member_item_state m
      join public.items i on i.id = m.item_id
      where m.user_id = current_user_id
        and i.space_id = target_space_id
        and m.status = 'in_progress'
        and m.deleted_at is null
    ) >= private.config_value('in_progress_shelf_slots') then
      raise exception 'shelf full';
    end if;
  end if;

  update public.member_item_state m
  set status = 'in_progress',
      stop_point = coalesce(nullif(btrim(stopped_at), ''), 'Partway through'),
      opened_at = coalesce(m.opened_at, now()),
      expires_at = case
        when m.not_finished_bonus_used then m.expires_at
        else m.expires_at + make_interval(days => private.config_value('not_finished_extension_days'))
      end,
      not_finished_bonus_used = true
  where m.item_id = target_item_id and m.user_id = current_user_id
  returning * into result;

  return result;
end;
$$;
