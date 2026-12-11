-- Saving a link to a space (CAP-4, ADR 0015). The save-item Edge Function
-- normalises the URL and calls this as the signed-in user. A caller who skips
-- the function can only weaken dedupe in their own spaces; membership,
-- capacity and the timer are still enforced here.

create function private.config_value(config_key text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select value from public.app_config where key = config_key;
$$;

revoke execute on function private.config_value(text) from public;

create function public.save_item(
  target_space_id uuid,
  item_url text,
  item_normalized_url text,
  item_source text default null,
  item_note text default null
)
returns table (item_id uuid, outcome text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  current_user_id uuid := (select auth.uid());
  target_kind public.space_kind;
  clean_note text := nullif(btrim(item_note), '');
  new_expires_at timestamptz :=
    now() + make_interval(months => private.config_value('item_timer_months'));
  existing_item_id uuid;
  my_state public.member_item_state;
  held_by_others boolean := false;
  result_outcome text;
begin
  select s.kind into target_kind
  from public.spaces s
  where s.id = target_space_id
    and s.deleted_at is null
    and private.is_space_member(s.id);

  -- One message for unknown, deleted and other people's spaces, so the
  -- response reveals nothing about which spaces exist.
  if not found then
    raise exception 'space not found';
  end if;

  -- Serialise saves that share a limit, so two at once can't both take the
  -- last slot. A personal space has one member, so the user covers it.
  perform pg_advisory_xact_lock(hashtextextended(
    case target_kind
      when 'personal' then 'save_item:user:' || current_user_id
      else 'save_item:space:' || target_space_id
    end,
    0
  ));

  select i.id into existing_item_id
  from public.items i
  where i.space_id = target_space_id and i.normalized_url = item_normalized_url;

  if existing_item_id is not null then
    select * into my_state
    from public.member_item_state m
    where m.item_id = existing_item_id and m.user_id = current_user_id;

    if my_state.item_id is not null and my_state.deleted_at is null then
      return query select existing_item_id, 'already_saved'::text, my_state.expires_at;
      return;
    end if;

    held_by_others := exists (
      select 1 from public.member_item_state m
      where m.item_id = existing_item_id
        and m.user_id <> current_user_id
        and m.deleted_at is null
    );
  end if;

  -- In a shared space an item someone already holds takes no new slot.
  if not (target_kind = 'shared' and held_by_others) then
    if target_kind = 'personal' and (
      select count(*)
      from public.member_item_state m
      join public.items i on i.id = m.item_id
      join public.spaces s on s.id = i.space_id
      where m.user_id = current_user_id
        and m.deleted_at is null
        and s.kind = 'personal'
    ) >= private.config_value('personal_capacity') then
      raise exception 'space full';
    end if;

    if target_kind = 'shared' and (
      select count(*)
      from public.items i
      where i.space_id = target_space_id
        and exists (
          select 1 from public.member_item_state m
          where m.item_id = i.id and m.deleted_at is null
        )
    ) >= private.config_value('shared_space_capacity') then
      raise exception 'space full';
    end if;
  end if;

  if existing_item_id is null then
    insert into public.items (space_id, url, normalized_url, source, added_by)
    values (target_space_id, item_url, item_normalized_url, item_source, current_user_id)
    returning id into existing_item_id;
  end if;

  if my_state.item_id is null then
    insert into public.member_item_state (item_id, user_id, note, expires_at)
    values (existing_item_id, current_user_id, clean_note, new_expires_at);
    result_outcome := 'saved';
  else
    -- A revisit: the item comes back from Recently Deleted as a fresh save.
    update public.member_item_state m
    set status = 'unopened',
        read_later_passes = 0,
        note = coalesce(clean_note, m.note),
        expires_at = new_expires_at,
        opened_at = null,
        deleted_at = null,
        deleted_reason = null
    where m.item_id = existing_item_id and m.user_id = current_user_id;
    result_outcome := 'revisited';
  end if;

  return query select existing_item_id, result_outcome, new_expires_at;
end;
$$;

revoke execute on function public.save_item(uuid, text, text, text, text) from public, anon;
grant execute on function public.save_item(uuid, text, text, text, text) to authenticated;
