-- Item notes go into the space note, and audio notes are dropped (ADR 0019,
-- #121). A note about an item becomes an entry in its space's note, headed
-- with the item's title and link, so it outlives the item (SPC-4). SPC-3 is
-- retired, so recordings and their bucket go.

-- 0. Storage objects can't be deleted with SQL: their files would stay behind.
-- So the recordings bucket must already be empty, emptied through the Storage
-- API. Checked first, so the migration stops before it changes anything.
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'recordings') then
    raise exception 'The recordings bucket still holds files. Empty it through the Storage API, then run this migration again.';
  end if;
end;
$$;

-- 1. Entries

-- One entry as it sits in the space note. Mirrors formatNoteEntry in
-- src/features/space-notes/note-entry.ts, which is the reference: the title
-- and name are kept on one line, a straight quote becomes a closing curly one
-- so it can't end the title early, and a "·" in the name becomes "-" so it
-- can't start another header segment. A missing title falls back to the
-- link's host, as the items repository shows it. author is null in a personal
-- space, and the header then has no name.
create function private.note_entry(
  item_title text,
  item_url text,
  author text,
  entry_text text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'From "'
    || btrim(replace(regexp_replace(
         coalesce(
           nullif(btrim(item_title), ''),
           regexp_replace(lower(substring(item_url from '^[a-zA-Z][a-zA-Z0-9+.-]*://([^/:?#]+)')), '^www\.', '')
         ),
         '\s+', ' ', 'g'), '"', '”'))
    || '" · ' || item_url
    || case
         when author is null then ''
         else ' · ' || btrim(replace(replace(regexp_replace(author, '\s+', ' ', 'g'), '"', '”'), '·', '-'))
       end
    || E'\n' || entry_text;
$$;

-- What other members see as a writer's name: their profile name, never their
-- email, and "A member" when they haven't set one (ADR 0019).
create function private.note_author(writer_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select nullif(btrim(regexp_replace(p.display_name, '\s+', ' ', 'g')), '')
     from public.profiles p where p.id = writer_id),
    'A member'
  );
$$;

revoke execute on function private.note_entry(text, text, text, text) from public;
revoke execute on function private.note_author(uuid) from public;

-- Adds one entry to the end of a space's note, after a blank line unless the
-- note is empty, and bumps its version, in one statement. Members appending
-- at the same time each wait for the row, so no entry is lost; that's why
-- this skips the version check (ADR 0012) that direct edits of the body keep.
-- A note that would pass 100,000 characters fails the table's check and
-- nothing changes. The client formats the entry (formatNoteEntry).
create function public.append_space_note(target_space_id uuid, entry text)
returns public.space_notes
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_entry text := nullif(btrim(entry, E' \t\r\n'), '');
  result public.space_notes;
begin
  -- One message for unknown, deleted and other people's spaces, as in save_item.
  if not exists (
    select 1 from public.spaces s
    where s.id = target_space_id
      and s.deleted_at is null
      and private.is_space_member(s.id)
  ) then
    raise exception 'space not found';
  end if;

  if clean_entry is null then
    raise exception 'entry is blank' using errcode = 'invalid_parameter_value';
  end if;

  -- Every space gets its note row when it's created; the insert covers a row
  -- that went missing all the same.
  insert into public.space_notes as n (space_id, body, updated_by)
  values (target_space_id, clean_entry, (select auth.uid()))
  on conflict (space_id) do update
    set body = case
          when n.body ~ '^\s*$' then excluded.body
          else n.body || E'\n\n' || excluded.body
        end,
        version = n.version + 1
  returning * into result;

  return result;
end;
$$;

revoke execute on function public.append_space_note(uuid, text) from public, anon;
grant execute on function public.append_space_note(uuid, text) to authenticated;

-- The caller's note about an item, added to the item's space note. In a
-- shared space the header names the writer.
-- Not security definer: its only caller, save_item, already runs as the owner.
create function private.append_item_note(target_item_id uuid, note_text text)
returns void
language sql
set search_path = ''
as $$
  select public.append_space_note(
    i.space_id,
    private.note_entry(
      i.title,
      i.url,
      case when s.kind = 'shared' then private.note_author((select auth.uid())) end,
      note_text
    )
  )
  from public.items i
  join public.spaces s on s.id = i.space_id
  where i.id = target_item_id;
$$;

revoke execute on function private.append_item_note(uuid, text) from public;

-- 2. save_item adds its note to the space note instead of the member's row,
-- on every path that saves or finds the item, the duplicate one included
-- (20261214120000). The save-item Edge Function keeps its note parameter.
-- Same signature, so create or replace keeps the grants.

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
  clean_note text := nullif(btrim(item_note, E' \t\r\n'), '');
  new_expires_at timestamptz :=
    now() + make_interval(days => private.config_value('item_timer_days'));
  existing_item_id uuid;
  my_state public.member_item_state;
  result_outcome text;
begin
  -- The limit the dropped member_item_state.note column held, with the same
  -- error code, now that save_item can be called without the Edge Function.
  if char_length(clean_note) > 2000 then
    raise exception 'note too long' using errcode = 'check_violation';
  end if;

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
      -- A note given with a duplicate is still added, rather than dropped
      -- without a word.
      if clean_note is not null then
        perform private.append_item_note(existing_item_id, clean_note);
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
    insert into public.member_item_state (item_id, user_id, expires_at)
    values (existing_item_id, current_user_id, new_expires_at);
    result_outcome := 'saved';
  else
    update public.member_item_state m
    set status = 'unopened',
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

  -- In the same transaction as the save: if the note can't be added (the
  -- space note is full), nothing is saved and the client keeps the text.
  if clean_note is not null then
    perform private.append_item_note(existing_item_id, clean_note);
  end if;

  return query select existing_item_id, result_outcome, new_expires_at;
end;
$$;

-- 3. Existing card notes move into space notes, oldest first, Let go items
-- included. Nothing is deleted. The migration runs without a signed-in user,
-- so updated_by is left empty. Each copy creates the note row if a space has
-- none, so no entry is skipped before the column is dropped. Checked against
-- fixture data by scripts/check-space-note-copy.sh.

-- A live personal space's notes go into its own note.
with entries as (
  select i.space_id,
    string_agg(
      private.note_entry(i.title, i.url, null, btrim(m.note, E' \t\r\n')),
      E'\n\n' order by m.created_at, i.id
    ) as body
  from public.member_item_state m
  join public.items i on i.id = m.item_id
  join public.spaces s on s.id = i.space_id
  where s.kind = 'personal'
    and s.deleted_at is null
    and nullif(btrim(m.note, E' \t\r\n'), '') is not null
  group by i.space_id
)
insert into public.space_notes as n (space_id, body)
select space_id, body from entries
on conflict (space_id) do update
  set body = case when n.body ~ '^\s*$' then excluded.body else n.body || E'\n\n' || excluded.body end,
      version = n.version + 1;

-- Notes in a shared space were private to their writer, so they don't go
-- into the shared note; and a deleted personal space's note can't be opened
-- again. Each writer gets those notes in a live personal space of their own,
-- "Notes from <space>", made if they don't have one (ADR 0019). Two spaces
-- whose names match, or match once cut to 60 characters, share one.
do $$
declare
  source record;
  notes_space_id uuid;
  notes_space_name text;
begin
  for source in
    select m.user_id, s.id as source_space_id, s.name as source_space_name,
      string_agg(
        private.note_entry(i.title, i.url, null, btrim(m.note, E' \t\r\n')),
        E'\n\n' order by m.created_at, i.id
      ) as body
    from public.member_item_state m
    join public.items i on i.id = m.item_id
    join public.spaces s on s.id = i.space_id
    where (s.kind = 'shared' or s.deleted_at is not null)
      and nullif(btrim(m.note, E' \t\r\n'), '') is not null
    group by m.user_id, s.id, s.name
    order by m.user_id, min(m.created_at), s.id
  loop
    notes_space_name := btrim(left('Notes from ' || btrim(source.source_space_name), 60));

    select s.id into notes_space_id
    from public.spaces s
    join public.space_members sm on sm.space_id = s.id
    where sm.user_id = source.user_id
      and s.kind = 'personal'
      and s.deleted_at is null
      and s.name = notes_space_name
    order by s.created_at, s.id
    limit 1;

    if notes_space_id is null then
      insert into public.spaces (name, kind)
      values (notes_space_name, 'personal')
      returning id into notes_space_id;

      insert into public.space_members (space_id, user_id, role)
      values (notes_space_id, source.user_id, 'owner');
    end if;

    insert into public.space_notes as n (space_id, body)
    values (notes_space_id, source.body)
    on conflict (space_id) do update
      set body = case when n.body ~ '^\s*$' then excluded.body else n.body || E'\n\n' || excluded.body end,
          version = n.version + 1;

    notes_space_id := null;
  end loop;
end;
$$;

-- 4. The card note goes. list_items returned it, and a changed result type
-- needs a drop rather than create or replace.

drop function public.list_items(timestamptz, uuid);

alter table public.member_item_state drop column note;

-- As in 20261215120000_list_unseen_shared_items.sql, without the note.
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

-- 5. Audio (SPC-3 is retired). private.space_id_from_path stays: the
-- profile-images policies use it.

drop trigger remove_recording_of_deleted_file on storage.objects;
drop function private.remove_recording_of_deleted_file();

drop policy "Members read their spaces' audio files" on storage.objects;
drop policy "Members upload audio files to their spaces" on storage.objects;
drop policy "Uploaders and owners delete audio files" on storage.objects;

drop table public.space_recordings;

-- Storage refuses SQL deletes unless this is set; the bucket is empty, so no
-- file is left without its row.
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.buckets where id = 'recordings';
