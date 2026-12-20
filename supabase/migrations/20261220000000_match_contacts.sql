-- Find friends from your contacts. The app sends SHA-256 hashes of the email
-- addresses in your contacts (lowercased, trimmed), never the addresses
-- themselves, and gets back the Razzi profiles whose sign-in email matches.
create or replace function public.match_contacts(p_hashes text[])
returns table (id uuid, username text, display_name text, bio text, avatar_path text,
               profile_layout smallint, is_private boolean, i_follow boolean, followers int)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.bio, p.avatar_path, p.profile_layout, p.is_private,
         is_follower(auth.uid(), p.id) as i_follow,
         (select count(*)::int from follows where followee_id = p.id and status = 'accepted') as followers
  from auth.users u
  join profiles p on p.id = u.id
  where auth.uid() is not null
    and coalesce(array_length(p_hashes, 1), 0) between 1 and 3000
    and u.email is not null
    and encode(sha256(convert_to(lower(btrim(u.email)), 'UTF8')), 'hex') = any (p_hashes)
    and p.id <> auth.uid()
    and not blocked_between(auth.uid(), p.id)
  order by i_follow, p.username
  limit 100
$$;

revoke execute on function public.match_contacts(text[]) from public, anon;
grant execute on function public.match_contacts(text[]) to authenticated;
