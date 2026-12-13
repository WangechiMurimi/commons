begin;
select plan(2);

-- TRUNCATE ignores RLS, so no client role may hold it, nor REFERENCES or
-- TRIGGER, on any table in public (#85).
select is_empty(
  $$select format('%s: %s', role_name, t.tablename)
    from pg_catalog.pg_tables t
    cross join (values ('anon'), ('authenticated')) as roles (role_name)
    where t.schemaname = 'public'
      and (
        has_table_privilege(role_name, format('public.%I', t.tablename), 'TRUNCATE')
        or has_table_privilege(role_name, format('public.%I', t.tablename), 'REFERENCES')
        or has_table_privilege(role_name, format('public.%I', t.tablename), 'TRIGGER')
      )$$,
  'Client roles cannot truncate, reference or add triggers to any table'
);

create table public.privileges_probe (id integer);

select ok(
  not has_table_privilege('authenticated', 'public.privileges_probe', 'TRUNCATE')
  and not has_table_privilege('anon', 'public.privileges_probe', 'TRUNCATE'),
  'Tables made by later migrations start without TRUNCATE for client roles'
);

select * from finish();
rollback;
