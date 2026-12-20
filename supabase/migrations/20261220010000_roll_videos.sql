-- Rolls can hold short videos too. They play muted, so no sound is ever shown.
-- A video's file and its poster (a still for covers) both sit in your rolls folder.

alter table public.roll_photos
  add column media_type text not null default 'image' check (media_type in ('image', 'video')),
  add column poster_path text unique,
  add constraint roll_photos_poster_matches_type check (
    (media_type = 'image' and poster_path is null) or (media_type = 'video' and poster_path is not null)
  );

drop policy "you can add photos to your rolls" on public.roll_photos;
create policy "you can add photos to your rolls"
  on public.roll_photos for insert to authenticated
  with check (
    exists (select 1 from rolls r where r.id = roll_id and r.owner_id = auth.uid())
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and split_part(storage_path, '/', 2) = 'rolls'
    and (poster_path is null
         or (split_part(poster_path, '/', 1) = auth.uid()::text and split_part(poster_path, '/', 2) = 'rolls'))
  );

-- Covers use the poster for videos.
create or replace function public.rolls_feed()
returns table (roll_id uuid, owner_id uuid, name text, shot_date text, camera text,
               created_at timestamptz, photo_count integer, opened boolean, cover_paths text[])
language sql stable security definer set search_path = public as $$
  select r.id, r.owner_id, r.name, r.shot_date, r.camera, r.created_at,
         (select count(*)::int from roll_photos rp where rp.roll_id = r.id),
         exists (select 1 from roll_opens o where o.roll_id = r.id and o.user_id = auth.uid()),
         array(select coalesce(rp.poster_path, rp.storage_path) from roll_photos rp where rp.roll_id = r.id
               order by rp.position, rp.created_at limit 4)
  from rolls r
  where auth.uid() is not null
    and r.created_at > now() - interval '7 days'
    and is_follower(auth.uid(), r.owner_id)
    and not blocked_between(auth.uid(), r.owner_id)
    and exists (select 1 from roll_photos rp where rp.roll_id = r.id)
  order by r.created_at desc
  limit 30
$$;
revoke execute on function public.rolls_feed() from public, anon;
grant execute on function public.rolls_feed() to authenticated;

-- Followers can read a roll video's poster as well as its file.
drop policy "read images you are allowed to see" on storage.objects;
create policy "read images you are allowed to see"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.photos p
                 where (p.storage_path = name or p.poster_path = name)
                   and public.can_view_photo(p.id))
      or exists (select 1 from public.roll_photos rp
                 where (rp.storage_path = name or rp.poster_path = name) and public.can_view_roll(rp.roll_id))
      or public.is_my_deleted_photo_file(name)
    )
  );

-- Posters go too when the account is deleted.
create or replace function public.account_files(p_user uuid)
returns table (bucket text, path text)
language sql stable security definer set search_path = public as $$
  select 'photos'::text, f
  from photos p,
       unnest(array_remove(array[p.storage_path, p.poster_path], null)) f
  where p.photographer_id = p_user
     or (exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id = p_user)
         and not exists (select 1 from photo_subjects s where s.photo_id = p.id and s.subject_id <> p_user))
  union all
  select 'photos'::text, f
  from roll_photos rp join rolls r on r.id = rp.roll_id,
       unnest(array_remove(array[rp.storage_path, rp.poster_path], null)) f
  where r.owner_id = p_user
  union all
  select 'avatars'::text, o.name
  from storage.objects o
  where o.bucket_id = 'avatars' and (storage.foldername(o.name))[1] = p_user::text
$$;
revoke execute on function public.account_files(uuid) from public, anon, authenticated;
grant execute on function public.account_files(uuid) to service_role;
