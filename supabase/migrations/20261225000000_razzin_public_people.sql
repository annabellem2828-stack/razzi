-- Razzin now recommends any public account, not just creators and brands.
-- Private accounts never show. A public account's approved razzis can be seen
-- by anyone (as "Public" says in sign-up), so Razzin can show them to people
-- who don't follow them yet.
create or replace function public.is_discoverable(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_id and not is_private)
$$;

-- Razzin, ranked for you:
--   + 4 for each person you follow who follows them (mutual friends, up to 5)
--   + 6 if someone you follow took the photo
--   + 5 if a brand you follow is also in the photo
--   + 3 for creators and brands
--   + 1 for each like in the last week
-- then newest first. Last 30 days, at most 50.
create or replace function public.razzin_feed()
returns table (photo_id uuid, subject_id uuid)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  mine as (select followee_id as id from follows, me where follower_id = me.id and status = 'accepted')
  select s.photo_id, s.subject_id
  from photo_subjects s
  join photos p on p.id = s.photo_id
  join profiles pr on pr.id = s.subject_id
  cross join me
  where me.id is not null
    and s.status = 'approved' and p.deleted_at is null
    and p.created_at > now() - interval '30 days'
    and not pr.is_private
    and s.subject_id <> me.id
    and not is_follower(me.id, s.subject_id)
    and not blocked_between(me.id, s.subject_id)
    and not blocked_between(me.id, p.photographer_id)
  order by
    4 * least(5, (select count(*) from follows f where f.followee_id = s.subject_id and f.status = 'accepted'
                  and f.follower_id in (select id from mine)))
    + case when p.photographer_id in (select id from mine) then 6 else 0 end
    + case when exists (select 1 from photo_subjects o join profiles b on b.id = o.subject_id
                        where o.photo_id = p.id and o.subject_id <> s.subject_id and o.status = 'approved'
                          and b.account_type = 'brand' and o.subject_id in (select id from mine)) then 5 else 0 end
    + case when pr.account_type in ('creator', 'brand') then 3 else 0 end
    + (select count(*) from likes l where l.photo_id = p.id and l.created_at > now() - interval '7 days')
    desc,
    p.created_at desc
  limit 50
$$;
revoke execute on function public.razzin_feed() from public, anon;
grant execute on function public.razzin_feed() to authenticated;
