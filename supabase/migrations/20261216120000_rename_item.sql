-- Renaming a saved item (#200, CAP-4, DECK-2). The title is shared by every
-- member, so only the member who added the item and the space owner may change
-- it; in a personal space that is the owner alone. Past space-note entries keep
-- the title they were written with, so nothing else is touched.
--
-- Raises:
--   'invalid title'      blank after trimming, or over 500 characters
--   'item not found'     unknown, in a space the caller isn't in, or let go for
--                        the caller (released, finished, expired or deleted)
--   'rename not allowed' a member who neither added the item nor owns the space
-- The last only reaches members, who can already see the item.
create function public.rename_item(target_item_id uuid, new_title text)
returns public.items
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  trimmed_title text := btrim(new_title, E' \t\r\n');
  target record;
  result public.items;
begin
  if trimmed_title is null or trimmed_title = '' or char_length(trimmed_title) > 500 then
    raise exception 'invalid title';
  end if;

  select
    i.added_by,
    sm.role,
    m.deleted_at,
    coalesce(m.status, 'unopened') as status,
    coalesce(m.expires_at, private.unseen_expires_at(i.created_at, sm.joined_at)) as expires_at
  into target
  from public.items i
  join public.spaces s on s.id = i.space_id and s.deleted_at is null
  join public.space_members sm on sm.space_id = i.space_id and sm.user_id = current_user_id
  left join public.member_item_state m on m.item_id = i.id and m.user_id = current_user_id
  where i.id = target_item_id
  for update of i;

  -- A waiting item past its timer has expired, even before the daily expiry
  -- job (#50) moves it to Let go; the client already shows it there.
  if not found
    or target.deleted_at is not null
    or (target.status in ('unopened', 'read_later') and target.expires_at <= now())
  then
    raise exception 'item not found';
  end if;

  -- An adder who deleted their account leaves added_by null, so the owner alone
  -- can rename what they added.
  if target.role <> 'owner' and target.added_by is distinct from current_user_id then
    raise exception 'rename not allowed';
  end if;

  update public.items i
  set title = trimmed_title
  where i.id = target_item_id
  returning * into result;

  return result;
end;
$$;

revoke execute on function public.rename_item(uuid, text) from public, anon;
grant execute on function public.rename_item(uuid, text) to authenticated;
