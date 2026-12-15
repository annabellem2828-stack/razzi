-- Search people by name or @username, from the search icon on the Feed.
-- With an empty search, suggests people followed by the people you follow.
-- Leaves out you and anyone on either side of a block.
create or replace function public.search_profiles(p_query text)
returns table (id uuid, username text, display_name text, bio text, avatar_path text,
               profile_layout smallint, is_private boolean, i_follow boolean, followers int)
language sql stable security definer set search_path = public as $$
  with q as (
    select lower(regexp_replace(btrim(coalesce(p_query, '')), '^@', '')) as t
  ),
  esc as (
    select t, replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') as e from q
  ),
  candidates as (
    select p.* from profiles p, esc
    where esc.t <> ''
      and (p.username like esc.e || '%' or lower(coalesce(p.display_name, '')) like '%' || esc.e || '%')
    union
    select p.* from profiles p, esc
    where esc.t = ''
      and p.id in (select f2.followee_id from follows f1
                   join follows f2 on f2.follower_id = f1.followee_id and f2.status = 'accepted'
                   where f1.follower_id = auth.uid() and f1.status = 'accepted')
      and not is_follower(auth.uid(), p.id)
  )
  select c.id, c.username, c.display_name, c.bio, c.avatar_path, c.profile_layout, c.is_private,
         is_follower(auth.uid(), c.id) as i_follow,
         (select count(*)::int from follows where followee_id = c.id and status = 'accepted') as followers
  from candidates c
  where auth.uid() is not null and c.id <> auth.uid() and not blocked_between(auth.uid(), c.id)
  order by (c.username = (select t from q)) desc, i_follow desc, followers desc, c.username
  limit 30
$$;
