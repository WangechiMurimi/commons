-- Who added each item, for shared spaces (SHR-2, #148). The app names other
-- members' items with "Added by <name>" and counts what is new since the
-- member's last visit, which needs who saved each item and when (added_at:
-- items.created_at, not created_at, which is when it reached this member).
--
-- The name is profiles.display_name, read here because the function runs as
-- its owner: members see each other's names through it, never their emails. A
-- member without a name gives '' and the app shows "a member". Personal spaces,
-- and items whose adder deleted their account, name no one.
--
-- A changed result type needs a drop rather than create or replace. Otherwise
-- as in 20261215130000_space_note_entries.sql.

drop function public.list_items(timestamptz, uuid);

create function public.list_items(deleted_after timestamptz, target_item_id uuid default null)
returns table (
  item_id uuid,
  space_id uuid,
  url text,
  title text,
  source text,
  kind public.item_kind,
  meta text,
  excerpt text,
  status public.item_status,
  stop_point text,
  expires_at timestamptz,
  opened_at timestamptz,
  deleted_at timestamptz,
  deleted_reason public.deleted_reason,
  created_at timestamptz,
  swap_bonus_used boolean,
  not_finished_bonus_used boolean,
  restore_days_used integer,
  added_by uuid,
  added_by_name text,
  added_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.space_id,
    i.url,
    i.title,
    i.source,
    i.kind,
    i.meta,
    i.excerpt,
    coalesce(m.status, 'unopened'),
    m.stop_point,
    coalesce(m.expires_at, private.unseen_expires_at(i.created_at, sm.joined_at)),
    m.opened_at,
    m.deleted_at,
    m.deleted_reason,
    coalesce(m.created_at, greatest(i.created_at, sm.joined_at)),
    coalesce(m.swap_bonus_used, false),
    coalesce(m.not_finished_bonus_used, false),
    coalesce(m.restore_days_used, 0),
    case when s.kind = 'shared' then i.added_by end,
    case when s.kind = 'shared' and i.added_by is not null then coalesce(p.display_name, '') end,
    case when s.kind = 'shared' then i.created_at end
  from public.items i
  join public.space_members sm on sm.space_id = i.space_id and sm.user_id = (select auth.uid())
  join public.spaces s on s.id = i.space_id
  left join public.member_item_state m on m.item_id = i.id and m.user_id = sm.user_id
  left join public.profiles p on p.id = i.added_by
  where (target_item_id is null or i.id = target_item_id)
    and case
      -- An unseen item in a deleted space never reached the member, and could
      -- not be restored, so it isn't shown in Let go.
      when m.item_id is null then s.deleted_at is null
      else m.deleted_at is null or m.deleted_at > deleted_after
    end;
$$;

revoke execute on function public.list_items(timestamptz, uuid) from public, anon;
grant execute on function public.list_items(timestamptz, uuid) to authenticated;
