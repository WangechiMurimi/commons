-- RSS and Atom feeds (RSS-1) and the queue of posts each one holds back
-- (RSS-2, ADR 0010). A feed belongs to the user who added it and delivers into
-- one space they are a member of. See ADR 0015.

create table public.feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  url text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  title text check (char_length(title) <= 300),
  -- Matches app_config.feed_post_cap. A column default can't read that table.
  post_cap integer not null default 5 check (post_cap > 0),
  created_at timestamptz not null default now(),
  unique (user_id, space_id, url)
);

create index feeds_space_id_idx on public.feeds (space_id);

alter table public.feeds enable row level security;

revoke all on public.feeds from anon;
revoke update on public.feeds from authenticated;
grant update (title, space_id, post_cap) on public.feeds to authenticated;

create policy "Users read their own feeds"
  on public.feeds for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users add feeds to spaces they belong to"
  on public.feeds for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_space_member(space_id)
  );

create policy "Users edit their own feeds"
  on public.feeds for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and private.is_space_member(space_id)
  );

create policy "Users remove their own feeds"
  on public.feeds for delete to authenticated
  using (user_id = (select auth.uid()));

-- A member who leaves can no longer deliver into the space, so their feeds
-- routed there go with them.
create function private.remove_feeds_of_member_who_left()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.feeds
  where user_id = old.user_id and space_id = old.space_id;
  return null;
end;
$$;

create trigger remove_feeds_of_member_who_left
  after delete on public.space_members
  for each row execute function private.remove_feeds_of_member_who_left();

-- Written only by the server's fetch and refill jobs (ADR 0014).
create table public.feed_entries (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid not null references public.feeds (id) on delete cascade,
  guid text not null check (char_length(guid) <= 2048),
  url text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  title text check (char_length(title) <= 500),
  published_at timestamptz,
  item_id uuid references public.items (id) on delete set null,
  -- Kept apart from item_id: once the item is finished or released and later
  -- deleted, item_id goes null, but the post must never be refilled (ADR 0010).
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (feed_id, guid)
);

-- The refill job takes the oldest undelivered posts of a feed.
create index feed_entries_undelivered_idx
  on public.feed_entries (feed_id, published_at)
  where delivered_at is null;
create index feed_entries_item_id_idx on public.feed_entries (item_id);

alter table public.feed_entries enable row level security;

revoke all on public.feed_entries from anon;
revoke insert, update, delete on public.feed_entries from authenticated;

create policy "Users read their own feeds' entries"
  on public.feed_entries for select to authenticated
  using (
    exists (
      select 1 from public.feeds f
      where f.id = feed_entries.feed_id and f.user_id = (select auth.uid())
    )
  );
