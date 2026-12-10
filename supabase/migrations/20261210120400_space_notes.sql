-- One running note per space (SPC-2). Saves carry the version they started
-- from, so a save based on an older version changes nothing and the client can
-- warn about the conflict (ADR 0012).

create table public.space_notes (
  space_id uuid primary key references public.spaces (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 100000),
  version integer not null default 1 check (version >= 1),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.space_notes enable row level security;

revoke all on public.space_notes from anon;
revoke insert, update, delete on public.space_notes from authenticated;
grant update (body, version) on public.space_notes to authenticated;

create policy "Members read their spaces' notes"
  on public.space_notes for select to authenticated
  using (private.is_space_member(space_id));

create policy "Members edit their spaces' notes"
  on public.space_notes for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));

create function private.create_note_for_new_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.space_notes (space_id) values (new.id);
  return null;
end;
$$;

create trigger create_note_for_new_space
  after insert on public.spaces
  for each row execute function private.create_note_for_new_space();

create function private.check_space_note_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version <> old.version + 1 then
    raise exception 'space note version must go up by one'
      using errcode = 'serialization_failure';
  end if;
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$$;

create trigger check_space_note_version
  before update on public.space_notes
  for each row execute function private.check_space_note_version();
