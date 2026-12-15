-- What 20261215130000_space_note_entries.sql should make of fixture.sql. Each
-- failed assert stops psql with its message. Run by scripts/check-space-note-copy.sh.

-- The note of the one live space a member owns with this name; errors if they
-- own more than one.
create function pg_temp.note_of(owner_id uuid, space_name text)
returns public.space_notes
language sql
as $$
  select n.*
  from public.space_notes n
  where n.space_id = (
    select s.id
    from public.spaces s
    join public.space_members sm on sm.space_id = s.id and sm.role = 'owner'
    where sm.user_id = owner_id and s.name = space_name and s.deleted_at is null
  );
$$;

do $$
declare
  a constant uuid := '77777777-0000-0000-0000-00000000000a';
  b constant uuid := '77777777-0000-0000-0000-00000000000b';
  note public.space_notes;
begin
  note := pg_temp.note_of(a, 'V Animals');
  assert note.body = E'Already written'
    || E'\n\nFrom "Otter" · https://example.com/otter\nFirst otter note'
    || E'\n\nFrom "example.com" · https://www.example.com/fox\nFox, no title'
    || E'\n\nFrom "Released" · https://example.com/released\nReleased but kept',
    format('V Animals: existing text, then each note oldest first, Let go included; got %L', note.body);
  assert note.version = 3, format('V Animals: one more version; got %s', note.version);

  note := pg_temp.note_of(a, 'V Recipes');
  assert note.body = E'From "Bread" · https://example.com/bread\nBread note',
    format('V Recipes: a note row is made when there is none; got %L', note.body);

  assert (select body from public.space_notes where space_id = '77777777-0000-0000-0001-000000000003') = '',
    'V Old: nothing is written into a deleted space''s note';
  note := pg_temp.note_of(a, 'Notes from V Old');
  assert note.body = E'From "Old thing" · https://example.com/old\nFrom a deleted space',
    format('A deleted personal space''s notes go to a live "Notes from" space; got %L', note.body);

  assert (select body from public.space_notes where space_id = '77777777-0000-0000-0001-000000000004') = '',
    'V Furniture: private notes stay out of the shared note';
  note := pg_temp.note_of(a, 'Notes from V Furniture');
  assert note.body = E'From "Chair" · https://example.com/chair\nA on the chair',
    format('A gets their own shared-space note; got %L', note.body);
  note := pg_temp.note_of(b, 'Notes from V Furniture');
  assert note.body = E'B already wrote this\n\nFrom "Chair" · https://example.com/chair\nB on the chair',
    format('B''s existing "Notes from" space is reused and added to; got %L', note.body);

  note := pg_temp.note_of(a, 'Notes from V Ideas');
  assert note.body = E'From "Idea 1" · https://example.com/idea-1\nIdea one'
    || E'\n\nFrom "Idea 2" · https://example.com/idea-2\nIdea two',
    format('Two shared spaces with one name share a "Notes from" space; got %L', note.body);

  assert (
    select count(*) from public.space_notes n
    join public.space_members sm on sm.space_id = n.space_id
    where sm.user_id in (a, b)
      and (n.body like '%No note%' or n.body like '%"Blank"%')
  ) = 0, 'Null and blank notes add nothing';

  assert not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'member_item_state' and column_name = 'note'
  ), 'member_item_state.note is dropped';

  raise notice 'space note copy: all checks passed';
end;
$$;
