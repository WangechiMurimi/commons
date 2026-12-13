-- Shared helpers for the database tests. pg_prove runs files in name order, so
-- this one runs first. It commits on purpose: every other file runs in its own
-- rolled-back transaction and needs these functions.
--
-- Because it commits, the `tests` schema stays in whatever database it runs
-- against, and tests.authenticate_as lets its caller act as any user. Run these
-- tests only against local Supabase or CI, never against a hosted project.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.create_user(new_user_id uuid, new_email text)
returns uuid
language sql
as $$
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (
    new_user_id,
    new_email,
    'authenticated',
    'authenticated',
    jsonb_build_object('display_name', split_part(new_email, '@', 1))
  )
  returning id;
$$;

-- Creates a space and its owner directly, skipping create_space, so tests can
-- choose the ids.
create or replace function tests.create_space(
  new_space_id uuid,
  new_name text,
  new_kind public.space_kind,
  owner_id uuid
)
returns uuid
language sql
as $$
  insert into public.spaces (id, name, kind) values (new_space_id, new_name, new_kind);
  insert into public.space_members (space_id, user_id, role)
  values (new_space_id, owner_id, 'owner');
  select new_space_id;
$$;

create or replace function tests.add_member(
  target_space_id uuid,
  member_id uuid,
  joined timestamptz default now()
)
returns void
language sql
as $$
  insert into public.space_members (space_id, user_id, role, joined_at)
  values (target_space_id, member_id, 'member', joined);
$$;

-- Acts as a signed-in user for the rest of the transaction. Undo with
-- `reset role;`.
create or replace function tests.authenticate_as(signed_in_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', signed_in_user_id, 'role', 'authenticated')::text,
    true
  );
end;
$$;

create or replace function tests.become_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end;
$$;

begin;
select plan(1);

select has_function('tests', 'authenticate_as', array['uuid'], 'Test helpers are installed');

select * from finish();
rollback;
