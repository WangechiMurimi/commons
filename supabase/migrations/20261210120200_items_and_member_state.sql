-- Items hold the shared link and metadata, never the content (ADR 0005).
-- member_item_state holds one member's progress, timer and Recently Deleted
-- state for one item (ADR 0009, ADR 0015).

create type public.item_status as enum ('unopened', 'read_later', 'in_progress', 'finished');
create type public.deleted_reason as enum ('finished', 'released', 'expired', 'space_deleted');

create table public.items (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  url text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  normalized_url text not null check (char_length(normalized_url) <= 2048),
  title text check (char_length(title) <= 500),
  thumbnail_url text check (thumbnail_url ~* '^https?://' and char_length(thumbnail_url) <= 2048),
  source text check (char_length(source) <= 100),
  -- Null once the saver deletes their account; the UI shows "Deleted user".
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  gone_at timestamptz,
  unique (space_id, normalized_url)
);

create table public.member_item_state (
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.item_status not null default 'unopened',
  read_later_passes integer not null default 0 check (read_later_passes >= 0),
  -- The item note and the stop point are one field (LIFE-3).
  note text check (char_length(note) <= 2000),
  expires_at timestamptz not null,
  opened_at timestamptz,
  deleted_at timestamptz,
  deleted_reason public.deleted_reason,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id),
  check ((deleted_at is null) = (deleted_reason is null))
);

create index member_item_state_user_id_idx on public.member_item_state (user_id);
-- For the daily expiry and permanent-deletion jobs (ADR 0008).
create index member_item_state_expiry_idx
  on public.member_item_state (expires_at)
  where status = 'unopened' and deleted_at is null;
create index member_item_state_deleted_at_idx
  on public.member_item_state (deleted_at)
  where deleted_at is not null;

-- Saving, swiping, finishing and restoring change these tables through
-- lifecycle functions added with those features, so the capacity and timer
-- rules can't be skipped from the client.
alter table public.items enable row level security;

revoke all on public.items from anon;
revoke insert, update, delete on public.items from authenticated;

create policy "Members read the items in their spaces"
  on public.items for select to authenticated
  using (private.is_space_member(space_id));

alter table public.member_item_state enable row level security;

revoke all on public.member_item_state from anon;
revoke insert, update, delete on public.member_item_state from authenticated;
grant update (note) on public.member_item_state to authenticated;

create policy "Members read their own progress"
  on public.member_item_state for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Members edit their own item notes"
  on public.member_item_state for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Items a member added stay when they leave (SHR-4); their progress goes.
create function private.remove_progress_of_member_who_left()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.member_item_state state
  using public.items item
  where item.id = state.item_id
    and item.space_id = old.space_id
    and state.user_id = old.user_id;
  return null;
end;
$$;

create trigger remove_progress_of_member_who_left
  after delete on public.space_members
  for each row execute function private.remove_progress_of_member_who_left();

-- Deleting a space sends every member's active items to Recently Deleted.
-- Rows already there keep their original reason.
create function private.move_space_items_to_recently_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.member_item_state state
  set deleted_at = new.deleted_at, deleted_reason = 'space_deleted'
  from public.items item
  where item.id = state.item_id
    and item.space_id = new.id
    and state.deleted_at is null;
  return null;
end;
$$;

create trigger move_space_items_to_recently_deleted
  after update of deleted_at on public.spaces
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.move_space_items_to_recently_deleted();
