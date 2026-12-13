-- Brings the schema in line with the canvas build (#92): what the front end
-- shows and the rules it applies that the first schema (#23) didn't hold.
-- See ADR 0015 (amended 2026-12-13), ADR 0017 and ADR 0018.

-- Space colours (ADR 0017). Names, not hex values, so the palette can be
-- retuned without migrating data. Existing spaces take the first colour.

alter table public.spaces
  add column colour text not null default 'sage'
    check (colour in ('sage', 'sand', 'mist', 'heather', 'clay', 'straw'));

drop function public.create_space(text, public.space_kind);

create function public.create_space(
  space_name text,
  space_kind public.space_kind,
  space_colour text default 'sage'
)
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

  insert into public.spaces (name, kind, colour)
  values (btrim(space_name), space_kind, space_colour)
  returning * into new_space;

  insert into public.space_members (space_id, user_id, role)
  values (new_space.id, current_user_id, 'owner');

  return new_space;
end;
$$;

revoke execute on function public.create_space(text, public.space_kind, text) from public, anon;
grant execute on function public.create_space(text, public.space_kind, text) to authenticated;

-- What a card shows besides the title and source: the kind of media, its
-- length or size as the source gives it ("12 min", "9 slides") and a short
-- excerpt. Still metadata, never the content (ADR 0005).

create type public.item_kind as enum ('video', 'visual', 'audio', 'article');

alter table public.items
  add column kind public.item_kind not null default 'article',
  add column meta text check (char_length(meta) <= 100),
  add column excerpt text check (char_length(excerpt) <= 1000);

-- One member's progress. The stop point is kept apart from the item note, so
-- writing where you stopped doesn't overwrite why you saved it (LIFE-3, SPC-4).
-- It is held only while the item is on the shelf. Each bonus is given once per
-- item, and restore days are spent from the allowance in app_config (ADR 0018).
-- read_later_passes went with DECK-3, which was retired.

alter table public.member_item_state
  drop column read_later_passes,
  add column stop_point text check (char_length(stop_point) <= 500),
  add column swap_bonus_used boolean not null default false,
  add column not_finished_bonus_used boolean not null default false,
  add column restore_days_used integer not null default 0 check (restore_days_used >= 0),
  add constraint member_item_state_stop_point_on_shelf
    check (stop_point is null or (status = 'in_progress' and deleted_at is null));

-- Deleting a space takes items off the shelf too, so the stop point goes.
create or replace function private.move_space_items_to_recently_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.member_item_state state
  set deleted_at = new.deleted_at, deleted_reason = 'space_deleted', stop_point = null
  from public.items item
  where item.id = state.item_id
    and item.space_id = new.id
    and state.deleted_at is null;
  return null;
end;
$$;

-- Limits, in the units the front end uses (src/features/items/rules.ts).
-- Days, not months, so the countdown on a card and the database agree to the
-- day. Values marked placeholder are still open PRD questions.

delete from public.app_config
where key in ('item_timer_months', 'not_finished_extension_months', 'read_later_passes_before_prompt');

insert into public.app_config (key, value, description) values
  ('item_timer_days', 90, 'Days an unopened item lives (LIFE-1). Placeholder: 2 or 3 months.'),
  ('not_finished_extension_days', 30, 'Days added once when an item is marked not finished (LIFE-3).'),
  ('swap_bonus_days', 15, 'Days added once when an item is swapped off a full shelf (LIFE-3).'),
  ('expired_restore_allowance_days', 14, 'Restore days each expired item can spend, 7 or 14 at a time (ADR 0018).');

update public.app_config set
  value = case key
    when 'in_progress_shelf_slots' then 8
    when 'personal_capacity' then 30
    when 'shared_space_capacity' then 30
  end,
  description = case key
    when 'in_progress_shelf_slots' then 'In-progress items per member per space (LIFE-3, ADR 0016).'
    when 'personal_capacity' then 'Items across all personal spaces (LIFE-5). Placeholder.'
    when 'shared_space_capacity' then 'Items in each shared space (LIFE-5). Placeholder: the personal number until decided.'
  end
where key in ('in_progress_shelf_slots', 'personal_capacity', 'shared_space_capacity');

-- Profile photo, cover image and notification switches (ACC-1, NOT-1). Images
-- live in the private `profile-images` bucket under `<user_id>/`. The three
-- switches are the canvas proposal; which events notify is still open.

alter table public.profiles
  add column photo_path text check (char_length(photo_path) <= 300 and photo_path like id::text || '/%'),
  add column cover_path text check (char_length(cover_path) <= 300 and cover_path like id::text || '/%'),
  add column notify_expiring boolean not null default true,
  add column notify_shelf boolean not null default false,
  add column notify_let_go boolean not null default false;

grant update (photo_path, cover_path, notify_expiring, notify_shelf, notify_let_go)
  on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-images',
  'profile-images',
  false,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
);

-- The first folder of a path is a uuid in both buckets: a space id in
-- `recordings`, a user id here.
create policy "Users and co-members read profile images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-images'
    and (
      private.space_id_from_path(name) = (select auth.uid())
      or private.shares_space_with(private.space_id_from_path(name))
    )
  );

create policy "Users upload their own profile images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-images'
    and owner_id = (select auth.uid())::text
    and private.space_id_from_path(name) = (select auth.uid())
  );

create policy "Users replace their own profile images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-images'
    and private.space_id_from_path(name) = (select auth.uid())
  )
  with check (
    bucket_id = 'profile-images'
    and owner_id = (select auth.uid())::text
    and private.space_id_from_path(name) = (select auth.uid())
  );

create policy "Users delete their own profile images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-images'
    and private.space_id_from_path(name) = (select auth.uid())
  );

-- Capacity, shared by saving and restoring.

-- Serialises changes that share a limit, so two at once can't both take the
-- last slot. A personal space has one member, so the user covers it.
create function private.lock_capacity(target_kind public.space_kind, target_space_id uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended(
    case target_kind
      when 'personal' then 'capacity:user:' || (select auth.uid())
      else 'capacity:space:' || target_space_id
    end,
    0
  ));
$$;

-- Whether the caller can take one more item into the space. Personal spaces
-- share one limit; a shared space counts each item at least one member holds.
create function private.has_free_slot(target_kind public.space_kind, target_space_id uuid)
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
          select 1 from public.member_item_state m
          where m.item_id = i.id and m.deleted_at is null
        )
    ) < private.config_value('shared_space_capacity')
  end;
$$;

-- In a shared space, an item another member still holds takes no new slot.
create function private.held_by_others(target_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.member_item_state m
    where m.item_id = target_item_id
      and m.user_id <> (select auth.uid())
      and m.deleted_at is null
  );
$$;

revoke execute on function private.lock_capacity(public.space_kind, uuid) from public;
revoke execute on function private.has_free_slot(public.space_kind, uuid) from public;
revoke execute on function private.held_by_others(uuid) from public;

-- save_item now takes the card's title, kind and length, and a revisit starts
-- a fresh item: no stop point, both bonuses and the restore allowance back
-- (ADR 0018).

drop function public.save_item(uuid, text, text, text, text);

create function public.save_item(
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

revoke execute on function public.save_item(uuid, text, text, text, text, text, public.item_kind, text) from public, anon;
grant execute on function public.save_item(uuid, text, text, text, text, text, public.item_kind, text) to authenticated;
