-- Profile picture, bio, profile layout and profile counts.
-- You choose your own profile picture. It lives in a separate "avatars"
-- bucket at avatars/<your id>/<file>.jpg.

alter table public.profiles
  add column bio text check (char_length(bio) <= 160),
  add column avatar_path text check (avatar_path is null or split_part(avatar_path, '/', 1) = id::text),
  -- Photos across on the profile: 3 = Grid, 2 = Big, 1 = Stack.
  add column profile_layout smallint not null default 3 check (profile_layout in (1, 2, 3));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "upload your own profile picture"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "signed-in users can see profile pictures"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

create policy "delete your own profile pictures"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Counts shown on a profile.
create or replace function public.profile_stats(p_user_id uuid)
returns table (photos_of int, followers int, following int, photos_taken int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from photo_subjects s join photos p on p.id = s.photo_id
      where s.subject_id = p_user_id and s.status = 'approved' and p.deleted_at is null),
    (select count(*)::int from follows where followee_id = p_user_id and status = 'accepted'),
    (select count(*)::int from follows where follower_id = p_user_id and status = 'accepted'),
    (select count(*)::int from photos p
      where p.photographer_id = p_user_id and p.deleted_at is null
        and exists (select 1 from photo_subjects s where s.photo_id = p.id and s.status = 'approved'))
$$;
