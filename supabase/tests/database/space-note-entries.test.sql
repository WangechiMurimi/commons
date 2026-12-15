begin;
select plan(20);

-- Furniture is shared by alice (owner) and bob; Old is a deleted shared space
-- of alice's. carol is not a member of either. tests.create_user gives each
-- user their email's local part as a profile name.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('d0000000-0000-0000-0000-000000000001', 'Old', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');
update public.spaces set deleted_at = now() where id = 'd0000000-0000-0000-0000-000000000001';

-- Appending
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select results_eq(
  $$select body, version from public.append_space_note(
    'f0000000-0000-0000-0000-000000000001',
    E'  From "Chair" · https://example.com/chair · bob\nFor the hallway \n'
  )$$,
  $$values (E'From "Chair" · https://example.com/chair · bob\nFor the hallway', 2)$$,
  'A member appends to an empty note: the entry is trimmed and the version goes up'
);

select results_eq(
  $$select body, version from public.append_space_note(
    'f0000000-0000-0000-0000-000000000001',
    E'From "Lamp" · https://example.com/lamp · bob\nToo bright'
  )$$,
  $$values (
    E'From "Chair" · https://example.com/chair · bob\nFor the hallway\n\nFrom "Lamp" · https://example.com/lamp · bob\nToo bright',
    3
  )$$,
  'A second entry follows the first after a blank line, and both are kept'
);

select is(
  (select updated_by from public.space_notes where space_id = 'f0000000-0000-0000-0000-000000000001'),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'The note records who appended last'
);

select throws_ok(
  $$select public.append_space_note('f0000000-0000-0000-0000-000000000001', E' \n ')$$,
  '22023',
  'entry is blank',
  'A blank entry is refused'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select throws_ok(
  $$select public.append_space_note('f0000000-0000-0000-0000-000000000001', 'x')$$,
  'P0001',
  'space not found',
  'A non-member cannot append'
);

select throws_ok(
  $$select public.append_space_note('99999999-9999-9999-9999-999999999999', 'x')$$,
  'P0001',
  'space not found',
  'An unknown space gives the same error'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.append_space_note('d0000000-0000-0000-0000-000000000001', 'x')$$,
  'P0001',
  'space not found',
  'A deleted space gives the same error'
);

-- The 100,000-character limit
reset role;
update public.space_notes
set body = repeat('a', 99990), version = version + 1
where space_id = 'f0000000-0000-0000-0000-000000000001';
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$select public.append_space_note('f0000000-0000-0000-0000-000000000001', repeat('b', 20))$$,
  '23514',
  null,
  'An append that would pass the limit is refused'
);

select results_eq(
  $$select char_length(body), version from public.space_notes
    where space_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values (99990, 4)$$,
  'A refused append changes nothing'
);

select tests.become_anon();

select throws_ok(
  $$select public.append_space_note('f0000000-0000-0000-0000-000000000001', 'x')$$,
  '42501',
  null,
  'Signed-out visitors cannot append'
);

reset role;

-- The entry header, kept in step with formatNoteEntry
select is(
  private.note_entry('Cat on "a"   piano', 'https://example.com/cat', null, 'Watch it'),
  E'From "Cat on ”a” piano" · https://example.com/cat\nWatch it',
  'A personal entry: the title on one line, straight quotes made curly, no name'
);

select is(
  private.note_entry(E'Chair\nguide', 'https://example.com/chair', E' Ann · "B"\n Smith ', 'Measure first'),
  E'From "Chair guide" · https://example.com/chair · Ann - ”B” Smith\nMeasure first',
  'A shared entry ends the header with the writer''s name, with no "·" inside it'
);

select is(
  private.note_entry(null, 'https://www.Example.com/robin?x=1', null, 'Later'),
  E'From "example.com" · https://www.Example.com/robin?x=1\nLater',
  'Without a title the header uses the link''s host'
);

select is(
  private.note_author('22222222-2222-2222-2222-222222222222'),
  'bob',
  'A writer is named by their profile name'
);

update public.profiles set display_name = '  ' where id = '22222222-2222-2222-2222-222222222222';

select is(
  private.note_author('22222222-2222-2222-2222-222222222222'),
  'A member',
  'A writer without a name is "A member", never their email'
);

-- What ADR 0019 removes
select hasnt_column('public', 'member_item_state', 'note', 'Items no longer hold a note of their own');
select hasnt_table('public', 'space_recordings', 'Recordings are gone');
select is_empty(
  $$select id from storage.buckets where id = 'recordings'$$,
  'The recordings bucket is gone'
);
select hasnt_trigger('storage', 'objects', 'remove_recording_of_deleted_file', 'The recordings trigger on Storage is gone');
select is_empty(
  $$select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in (
        'Members read their spaces'' audio files',
        'Members upload audio files to their spaces',
        'Uploaders and owners delete audio files'
      )$$,
  'The recordings Storage policies are gone'
);

select * from finish();
rollback;
