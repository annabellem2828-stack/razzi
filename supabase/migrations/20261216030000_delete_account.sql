-- Deleting an account (Settings > Delete account).
-- The delete-account Edge Function calls these with the service role, removes
-- the files through the Storage API, then deletes the user through Supabase
-- Auth. Deleting the auth user removes the profile, and with it everything that
-- references it: photos they took, follows, likes, comments, chats, saves.

-- Every stored file that goes with the account: photos and videos they took
-- (and video stills), photos of them that nobody else is in, and their
-- profile picture.
create function public.account_files(p_user uuid)
returns table (bucket text, path text)
language sql stable security definer set search_path = public as $$
  select 'photos'::text, f
  from photos p,
       unnest(array_remove(array[p.storage_path, p.poster_path], null)) f
  where p.photographer_id = p_user
     or (exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id = p_user)
         and not exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id <> p_user))
  union all
  select 'avatars'::text, o.name
  from storage.objects o
  where o.bucket_id = 'avatars' and (storage.foldername(o.name))[1] = p_user::text
$$;

-- Photos of them that nobody else is in. Photos that also show other people
-- stay for those people; this person just drops out of them.
create function public.purge_photos_of(p_user uuid)
returns void
language sql security definer set search_path = public as $$
  delete from photos p
  where exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id = p_user)
    and not exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id <> p_user)
$$;

revoke execute on function public.account_files(uuid) from public, anon, authenticated;
revoke execute on function public.purge_photos_of(uuid) from public, anon, authenticated;
grant execute on function public.account_files(uuid) to service_role;
grant execute on function public.purge_photos_of(uuid) to service_role;
