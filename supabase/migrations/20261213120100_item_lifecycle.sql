-- What a member does to an item after saving it (DECK-1, LIFE-2 to LIFE-4),
-- one function per ItemsRepository method. They change only the caller's own
-- member_item_state row, so one member's progress never moves another's
-- (ADR 0009). Each refusal that could reveal another member's item uses the
-- same 'item not found' message.
--
-- status describes where the item sits: 'unopened' is in the deck (the front
-- end's "waiting"), 'in_progress' is on the shelf. An item set back or
-- restored returns to the deck as 'unopened'; opened_at keeps the history.

-- Release (swipe left): to Recently Deleted from the deck or the shelf.
create function public.release_item(target_item_id uuid)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.member_item_state;
begin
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

-- Finished: to Recently Deleted, leaving the shelf if it was there.
create function public.finish_item(target_item_id uuid)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.member_item_state;
begin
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

-- Not finished: onto the shelf with where the member stopped, and one extra
-- month on the timer, given once per item. Updating the stop point of an item
-- already on the shelf takes no new slot.
create function public.mark_item_not_finished(target_item_id uuid, stopped_at text default null)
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

-- Swap: off the shelf and back into the deck, with 15 extra days once.
create function public.set_item_back(target_item_id uuid)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.member_item_state;
begin
  update public.member_item_state m
  set status = 'unopened',
      stop_point = null,
      expires_at = case
        when m.swap_bonus_used then m.expires_at
        else m.expires_at + make_interval(days => private.config_value('swap_bonus_days'))
      end,
      swap_bonus_used = true
  where m.item_id = target_item_id
    and m.user_id = (select auth.uid())
    and m.status = 'in_progress'
    and m.deleted_at is null
  returning * into result;

  if not found then
    raise exception 'item not found';
  end if;

  return result;
end;
$$;

-- Restore from Recently Deleted to the space's deck. Only into a space that
-- still exists and has a free slot (LIFE-4). A released or finished item keeps
-- its timer; an expired one needs 7 or 14 days from its allowance (ADR 0018).
create function public.restore_item(target_item_id uuid, restore_days integer default null)
returns public.member_item_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  mine public.member_item_state;
  target_space public.spaces;
  result public.member_item_state;
begin
  -- Take the capacity lock before locking the member's row, the same order as
  -- save_item, so a restore and a save of the same link at once can't
  -- deadlock. The space is looked up only through the caller's own row, so an
  -- outsider learns nothing about the item.
  select s.* into target_space
  from public.items i
  join public.spaces s on s.id = i.space_id
  join public.member_item_state m on m.item_id = i.id and m.user_id = current_user_id
  where i.id = target_item_id;

  if not found then
    raise exception 'item not found';
  end if;

  perform private.lock_capacity(target_space.kind, target_space.id);

  select m.* into mine
  from public.member_item_state m
  where m.item_id = target_item_id
    and m.user_id = current_user_id
    and m.deleted_at is not null
    and m.deleted_at > now() - make_interval(days => private.config_value('recently_deleted_days'))
  for update;

  if not found then
    raise exception 'item not found';
  end if;

  if target_space.deleted_at is not null then
    raise exception 'space deleted';
  end if;

  if mine.deleted_reason = 'expired' and (
    restore_days is null
    or restore_days not in (7, 14)
    or mine.restore_days_used + restore_days
      > private.config_value('expired_restore_allowance_days')
  ) then
    raise exception 'restore not allowed';
  end if;

  if not (
    (target_space.kind = 'shared' and private.held_by_others(target_item_id))
    or private.has_free_slot(target_space.kind, target_space.id)
  ) then
    raise exception 'space full';
  end if;

  update public.member_item_state m
  set status = 'unopened',
      deleted_at = null,
      deleted_reason = null,
      expires_at = case
        when mine.deleted_reason = 'expired' then now() + make_interval(days => restore_days)
        else m.expires_at
      end,
      restore_days_used = case
        when mine.deleted_reason = 'expired' then m.restore_days_used + restore_days
        else m.restore_days_used
      end
  where m.item_id = target_item_id and m.user_id = current_user_id
  returning * into result;

  return result;
end;
$$;

revoke execute on function public.release_item(uuid) from public, anon;
revoke execute on function public.finish_item(uuid) from public, anon;
revoke execute on function public.mark_item_not_finished(uuid, text) from public, anon;
revoke execute on function public.set_item_back(uuid) from public, anon;
revoke execute on function public.restore_item(uuid, integer) from public, anon;
grant execute on function public.release_item(uuid) to authenticated;
grant execute on function public.finish_item(uuid) to authenticated;
grant execute on function public.mark_item_not_finished(uuid, text) to authenticated;
grant execute on function public.set_item_back(uuid) to authenticated;
grant execute on function public.restore_item(uuid, integer) to authenticated;
