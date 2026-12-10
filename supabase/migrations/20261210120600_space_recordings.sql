-- Audio recordings in a space note (SPC-3). The file lives in the private
-- `recordings` Storage bucket under `<space_id>/`; this table lists them in
-- the order they were made. See ADR 0015.

create table public.space_recordings (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  -- Null once the recorder deletes their account. Whether their recordings
  -- should go too is ADR 0015 open question 3; until then they stay.
  recorded_by uuid references auth.users (id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  duration_ms integer not null check (duration_ms > 0),
  created_at timestamptz not null default now(),
  -- Ties the row to a file in its own space's folder, which is what the
  -- Storage policies below check.
  check (storage_path like space_id::text || '/%')
);

create index space_recordings_space_id_created_at_idx
  on public.space_recordings (space_id, created_at);

alter table public.space_recordings enable row level security;

revoke all on public.space_recordings from anon;
revoke update on public.space_recordings from authenticated;

create policy "Members read their spaces' recordings"
  on public.space_recordings for select to authenticated
  using (private.is_space_member(space_id));

create policy "Members add recordings in their own name"
  on public.space_recordings for insert to authenticated
  with check (
    recorded_by = (select auth.uid())
    and private.is_space_member(space_id)
  );

create policy "Recorders and owners delete recordings"
  on public.space_recordings for delete to authenticated
  using (
    recorded_by = (select auth.uid())
    or private.is_space_owner(space_id)
  );

-- Storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recordings',
  'recordings',
  false,
  26214400, -- 25 MB
  array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-m4a']
);

-- Returns null instead of raising, so a malformed path simply fails the
-- policy check rather than erroring the whole request.
create function private.space_id_from_path(object_path text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(object_path, '/', 1)
      ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_path, '/', 1)::uuid
  end;
$$;

create policy "Members read their spaces' audio files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'recordings'
    and private.is_space_member(private.space_id_from_path(name))
  );

create policy "Members upload audio files to their spaces"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'recordings'
    and owner_id = (select auth.uid())::text
    and private.is_space_member(private.space_id_from_path(name))
  );

create policy "Uploaders and owners delete audio files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'recordings'
    and (
      owner_id = (select auth.uid())::text
      or private.is_space_owner(private.space_id_from_path(name))
    )
  );
