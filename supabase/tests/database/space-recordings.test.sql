begin;
select plan(20);

-- Furniture is shared by alice (owner) and bob. Animals is alice's personal
-- space. carol belongs to neither.
select tests.create_user('11111111-1111-1111-1111-111111111111', 'alice@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'bob@example.test');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'carol@example.test');

select tests.create_space('f0000000-0000-0000-0000-000000000001', 'Furniture', 'shared', '11111111-1111-1111-1111-111111111111');
select tests.create_space('a0000000-0000-0000-0000-000000000001', 'Animals', 'personal', '11111111-1111-1111-1111-111111111111');
select tests.add_member('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');

-- Storage blocks direct SQL deletes unless this is set; the policies are
-- what's under test here.
select set_config('storage.allow_delete_query', 'true', true);

-- Recording rows
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select lives_ok(
  $$insert into public.space_recordings (id, space_id, recorded_by, storage_path, duration_ms)
    values ('d0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
            '22222222-2222-2222-2222-222222222222',
            'f0000000-0000-0000-0000-000000000001/d0000000-0000-0000-0000-000000000001.webm', 4000)$$,
  'Members can add a recording to their space'
);

select results_eq(
  'select id from public.space_recordings',
  $$values ('d0000000-0000-0000-0000-000000000001'::uuid)$$,
  'Members can read their space''s recordings'
);

select throws_ok(
  $$insert into public.space_recordings (space_id, recorded_by, storage_path, duration_ms)
    values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
            'f0000000-0000-0000-0000-000000000001/spoof.webm', 4000)$$,
  '42501',
  null,
  'Members cannot record in someone else''s name'
);

select throws_ok(
  $$insert into public.space_recordings (space_id, recorded_by, storage_path, duration_ms)
    values ('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
            'a0000000-0000-0000-0000-000000000001/elsewhere.webm', 4000)$$,
  '23514',
  null,
  'A recording''s file must sit in its own space''s folder'
);

select throws_ok(
  $$insert into public.space_recordings (space_id, recorded_by, storage_path, duration_ms)
    values ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
            'a0000000-0000-0000-0000-000000000001/intruder.webm', 4000)$$,
  '42501',
  null,
  'Members cannot add recordings to spaces they are not in'
);

select throws_ok(
  $$update public.space_recordings set duration_ms = 1
    where id = 'd0000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'Recordings cannot be edited'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

insert into public.space_recordings (id, space_id, recorded_by, storage_path, duration_ms)
values ('d0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111',
        'f0000000-0000-0000-0000-000000000001/d0000000-0000-0000-0000-000000000002.webm', 6000);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select is_empty(
  'select id from public.space_recordings',
  'Non-members cannot read recordings'
);

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select is_empty(
  $$delete from public.space_recordings
    where id = 'd0000000-0000-0000-0000-000000000002' returning id$$,
  'Members cannot delete someone else''s recording'
);

select isnt_empty(
  $$delete from public.space_recordings
    where id = 'd0000000-0000-0000-0000-000000000001' returning id$$,
  'Members can delete their own recording'
);

insert into public.space_recordings (id, space_id, recorded_by, storage_path, duration_ms)
values ('d0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001',
        '22222222-2222-2222-2222-222222222222',
        'f0000000-0000-0000-0000-000000000001/d0000000-0000-0000-0000-000000000003.webm', 2000);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select isnt_empty(
  $$delete from public.space_recordings
    where id = 'd0000000-0000-0000-0000-000000000003' returning id$$,
  'Owners can delete any recording in their space'
);

select tests.become_anon();

select throws_ok(
  'select id from public.space_recordings',
  '42501',
  null,
  'Signed-out visitors cannot read recordings'
);

-- Audio files in the recordings bucket
reset role;

insert into storage.objects (bucket_id, name, owner_id) values
  ('recordings', 'f0000000-0000-0000-0000-000000000001/alice-1.webm', '11111111-1111-1111-1111-111111111111'),
  ('recordings', 'f0000000-0000-0000-0000-000000000001/bob-2.webm', '22222222-2222-2222-2222-222222222222');

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');

select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('recordings', 'f0000000-0000-0000-0000-000000000001/bob-1.webm',
            '22222222-2222-2222-2222-222222222222')$$,
  'Members can upload to their space''s folder'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('recordings', 'a0000000-0000-0000-0000-000000000001/bob.webm',
            '22222222-2222-2222-2222-222222222222')$$,
  '42501',
  null,
  'Members cannot upload to another space''s folder'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('recordings', 'not-a-space/bob.webm', '22222222-2222-2222-2222-222222222222')$$,
  '42501',
  null,
  'Files outside a space folder are rejected'
);

select results_eq(
  $$select name from storage.objects where bucket_id = 'recordings' order by name$$,
  $$values ('f0000000-0000-0000-0000-000000000001/alice-1.webm'),
           ('f0000000-0000-0000-0000-000000000001/bob-1.webm'),
           ('f0000000-0000-0000-0000-000000000001/bob-2.webm')$$,
  'Members can read their space''s audio files'
);

select is_empty(
  $$delete from storage.objects
    where bucket_id = 'recordings' and name = 'f0000000-0000-0000-0000-000000000001/alice-1.webm'
    returning name$$,
  'Members cannot delete files someone else uploaded'
);

select isnt_empty(
  $$delete from storage.objects
    where bucket_id = 'recordings' and name = 'f0000000-0000-0000-0000-000000000001/bob-1.webm'
    returning name$$,
  'Members can delete files they uploaded'
);

select tests.authenticate_as('33333333-3333-3333-3333-333333333333');

select is_empty(
  $$select name from storage.objects where bucket_id = 'recordings'$$,
  'Non-members cannot read the audio files'
);

select is_empty(
  $$delete from storage.objects
    where bucket_id = 'recordings' and name = 'f0000000-0000-0000-0000-000000000001/bob-2.webm'
    returning name$$,
  'Non-members cannot delete the audio files'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');

select isnt_empty(
  $$delete from storage.objects
    where bucket_id = 'recordings' and name = 'f0000000-0000-0000-0000-000000000001/bob-2.webm'
    returning name$$,
  'Owners can delete any audio file in their space'
);

select * from finish();
rollback;
