-- Follow-ups from the reviews of #83 and #84 (#85).

-- 1. Deleting a space. The deletion time is copied into every member's
-- Recently Deleted rows, so a client that could write it could backdate it and
-- purge their items early. Owners now delete through delete_space(), which
-- always uses now().

revoke update (deleted_at) on public.spaces from authenticated;

create function public.delete_space(target_space_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.spaces
  set deleted_at = now()
  where id = target_space_id
    and deleted_at is null
    and private.is_space_owner(id);

  -- One message for unknown, already deleted and other people's spaces.
  if not found then
    raise exception 'space not found';
  end if;
end;
$$;

revoke execute on function public.delete_space(uuid) from public, anon;
grant execute on function public.delete_space(uuid) to authenticated;

-- 2. The expiry index covers every row still in the deck. Nothing sets
-- read_later since DECK-3 was retired, but a row that has it must still expire
-- (LIFE-1).

drop index public.member_item_state_expiry_idx;
create index member_item_state_expiry_idx
  on public.member_item_state (expires_at)
  where status in ('unopened', 'read_later') and deleted_at is null;

-- 3. Supabase grants every table privilege to anon and authenticated by
-- default. The earlier migrations revoked writes but left TRUNCATE (which
-- ignores RLS), REFERENCES and TRIGGER. Revoke them from every table here, and
-- from tables made later.

do $$
declare
  table_name text;
begin
  for table_name in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format(
      'revoke truncate, references, trigger on public.%I from anon, authenticated',
      table_name
    );
  end loop;
end;
$$;

alter default privileges in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;

-- 4. Time zones. A check constraint must only call immutable functions, and
-- the list of time zone names can change with a Postgres update, so the check
-- moves to a trigger. It raises the same error code as the constraint did.

alter table public.profiles drop constraint profiles_time_zone_check;

create function private.check_time_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_time_zone(new.time_zone) then
    raise exception 'unknown time zone' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger check_time_zone
  before insert or update of time_zone on public.profiles
  for each row execute function private.check_time_zone();

-- 5. Feeds. A user can lower a feed's cap but not raise it past
-- app_config.feed_post_cap (RSS-2), and can't route a feed into a deleted
-- space. The refill job (ADR 0010) must also skip feeds whose space has been
-- deleted since.

create function private.check_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.post_cap > private.config_value('feed_post_cap') then
    raise exception 'feed cap above the limit' using errcode = 'check_violation';
  end if;

  if exists (
    select 1 from public.spaces where id = new.space_id and deleted_at is not null
  ) then
    raise exception 'space not found';
  end if;

  return new;
end;
$$;

create trigger check_feed
  before insert or update of space_id, post_cap on public.feeds
  for each row execute function private.check_feed();

-- 6. Recordings. A row deleted without its file, or a file without its row,
-- would be orphaned. Members now delete only the file, through the Storage
-- API, and its row goes with it. Rows removed when a space is permanently
-- deleted, and files whose row was never written, are left to the daily
-- cleanup job (ADR 0014), which deletes files through the Storage API.

revoke delete on public.space_recordings from authenticated;
drop policy "Recorders and owners delete recordings" on public.space_recordings;

create function private.remove_recording_of_deleted_file()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.space_recordings where storage_path = old.name;
  return null;
end;
$$;

create trigger remove_recording_of_deleted_file
  after delete on storage.objects
  for each row
  when (old.bucket_id = 'recordings')
  execute function private.remove_recording_of_deleted_file();
