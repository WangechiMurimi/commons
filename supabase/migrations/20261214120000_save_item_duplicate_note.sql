-- Follow-up from the #91 review (#98): saving a link that is already in the
-- space returned before applying the note, so the note was lost. A non-blank
-- note now replaces the member's note, as it does on a revisit. Only that
-- branch changes; create or replace keeps the existing grants.

create or replace function public.save_item(
  target_space_id uuid,
  item_url text,
  item_normalized_url text,
  item_source text default null,
  item_note text default null,
  item_title text default null,
  item_kind public.item_kind default 'article',
  item_meta text default null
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
    now() + make_interval(days => private.config_value('item_timer_days'));
  existing_item_id uuid;
  my_state public.member_item_state;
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

  perform private.lock_capacity(target_kind, target_space_id);

  select i.id into existing_item_id
  from public.items i
  where i.space_id = target_space_id and i.normalized_url = item_normalized_url;

  if existing_item_id is not null then
    select * into my_state
    from public.member_item_state m
    where m.item_id = existing_item_id and m.user_id = current_user_id;

    if my_state.item_id is not null and my_state.deleted_at is null then
      -- A note given with a duplicate replaces the old one, as on a revisit,
      -- rather than being dropped without a word.
      if clean_note is not null then
        update public.member_item_state m
        set note = clean_note
        where m.item_id = existing_item_id and m.user_id = current_user_id;
      end if;
      return query select existing_item_id, 'already_saved'::text, my_state.expires_at;
      return;
    end if;
  end if;

  if not (
    (target_kind = 'shared' and existing_item_id is not null and private.held_by_others(existing_item_id))
    or private.has_free_slot(target_kind, target_space_id)
  ) then
    raise exception 'space full';
  end if;

  -- The first saver's metadata stays; another member saving the same link
  -- doesn't rewrite the card for everyone.
  if existing_item_id is null then
    insert into public.items (space_id, url, normalized_url, source, title, kind, meta, added_by)
    values (
      target_space_id,
      item_url,
      item_normalized_url,
      item_source,
      nullif(btrim(item_title), ''),
      item_kind,
      nullif(btrim(item_meta), ''),
      current_user_id
    )
    returning id into existing_item_id;
  end if;

  if my_state.item_id is null then
    insert into public.member_item_state (item_id, user_id, note, expires_at)
    values (existing_item_id, current_user_id, clean_note, new_expires_at);
    result_outcome := 'saved';
  else
    update public.member_item_state m
    set status = 'unopened',
        note = coalesce(clean_note, m.note),
        stop_point = null,
        expires_at = new_expires_at,
        opened_at = null,
        deleted_at = null,
        deleted_reason = null,
        swap_bonus_used = false,
        not_finished_bonus_used = false,
        restore_days_used = 0
    where m.item_id = existing_item_id and m.user_id = current_user_id;
    result_outcome := 'revisited';
  end if;

  return query select existing_item_id, result_outcome, new_expires_at;
end;
$$;
