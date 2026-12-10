-- Limits the PRD still marks [TBD] live here, so settling one is an update,
-- not a migration. Values marked placeholder are not final.

create table public.app_config (
  key text primary key,
  value integer not null check (value > 0),
  description text not null
);

alter table public.app_config enable row level security;

revoke all on public.app_config from anon;
revoke insert, update, delete on public.app_config from authenticated;

create policy "Signed-in users read the limits"
  on public.app_config for select to authenticated
  using (true);

insert into public.app_config (key, value, description) values
  ('item_timer_months', 3, 'Months an unopened item lives (LIFE-1). Placeholder: 2 or 3.'),
  ('not_finished_extension_months', 1, 'Months added when an item is marked not finished (LIFE-3).'),
  ('in_progress_shelf_slots', 3, 'In-progress items per member per space (LIFE-3).'),
  ('read_later_passes_before_prompt', 3, 'Read-later passes before "still want this?" (DECK-3). Placeholder.'),
  ('personal_capacity', 50, 'Items across all personal spaces (LIFE-5). Placeholder.'),
  ('shared_space_capacity', 25, 'Items in each shared space (LIFE-5). Placeholder.'),
  ('feed_post_cap', 5, 'Posts each feed shows at once (RSS-2). Placeholder.'),
  ('recently_deleted_days', 30, 'Days before Recently Deleted items are deleted permanently (LIFE-4).');
