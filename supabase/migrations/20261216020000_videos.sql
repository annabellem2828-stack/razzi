-- Videos: short clips (up to 15 seconds) go through exactly the same rules as
-- photos: taken in Razzi or in the last 5 minutes, sent only to people you
-- follow, and on nobody's profile until they approve it.
--
-- A video is a row in photos with media_type = 'video'. Its file sits at
-- storage_path (<photographer id>/<uuid>.mp4) and a still for grids and
-- loading sits next to it at poster_path (the same path plus '.jpg').

alter table public.photos
  add column media_type text not null default 'image' check (media_type in ('image', 'video')),
  add column poster_path text,
  add column duration_ms integer;

alter table public.photos
  add constraint photos_video_fields check (
    (media_type = 'image' and poster_path is null and duration_ms is null)
    or (media_type = 'video'
        and poster_path = storage_path || '.jpg'
        and duration_ms between 1 and 15500)
  );

-- Let the bucket hold short videos as well as images.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/quicktime'],
       file_size_limit = 52428800
 where id = 'photos';

-- The poster still can be read, and cleaned up, exactly like its video.
create or replace function public.is_my_deleted_photo_file(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from photos p
                 join photo_subjects s on s.photo_id = p.id
                 where (p.storage_path = p_name or p.poster_path = p_name)
                   and p.deleted_at is not null
                   and s.subject_id = auth.uid())
$$;

drop policy "read images you are allowed to see" on storage.objects;
create policy "read images you are allowed to see"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      -- your own uploads (needed before submit_photo links them)
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.photos p
                 where (p.storage_path = name or p.poster_path = name)
                   and public.can_view_photo(p.id))
      -- so a subject who declined can delete the file (delete needs select)
      or public.is_my_deleted_photo_file(name)
    )
  );

-- submit_photo gains the media type and, for videos, the length.
drop function public.submit_photo(text, text, text, timestamptz, uuid[], text);

create function public.submit_photo(
  p_storage_path text,
  p_sha256 text,
  p_source text,
  p_taken_at timestamptz,
  p_subject_ids uuid[],
  p_caption text default null,
  p_media_type text default 'image',
  p_duration_ms integer default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  subject uuid;
  new_id uuid;
  poster text;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  if p_storage_path is null or split_part(p_storage_path, '/', 1) <> me::text then
    raise exception 'Upload path must be in your own folder';
  end if;

  if not exists (select 1 from storage.objects
                 where bucket_id = 'photos' and name = p_storage_path) then
    raise exception 'Upload the image before submitting it';
  end if;

  if p_media_type = 'video' then
    poster := p_storage_path || '.jpg';
    if not exists (select 1 from storage.objects where bucket_id = 'photos' and name = poster) then
      raise exception 'Upload the video''s still before submitting it';
    end if;
    if p_duration_ms is null or p_duration_ms < 1 or p_duration_ms > 15500 then
      raise exception 'Videos can be up to 15 seconds';
    end if;
  elsif p_media_type <> 'image' then
    raise exception 'Unknown media type';
  end if;

  -- The freshness check. The server's clock decides, not the phone's.
  if p_taken_at > now() + clock_skew_allowance() then
    raise exception 'Photo time is in the future; check your phone''s clock';
  end if;
  if p_taken_at < now() - freshness_window() then
    raise exception 'Older than 5 minutes';
  end if;

  if coalesce(array_length(p_subject_ids, 1), 0) = 0 then
    raise exception 'Tag at least one person';
  end if;
  if array_length(p_subject_ids, 1) > 10 then
    raise exception 'Tag at most 10 people';
  end if;

  foreach subject in array p_subject_ids loop
    if subject = me then
      raise exception 'You can''t post photos of yourself on Razzi';
    end if;
    -- You can snap someone only if you follow them (accepted, for private
    -- accounts). Brands are the exception: anyone can tag a brand, and the
    -- brand still approves it like anyone else.
    if blocked_between(me, subject) or not (is_follower(me, subject) or is_brand(subject)) then
      raise exception 'You can only tag people you follow';
    end if;
  end loop;

  if exists (select 1 from photos where sha256 = lower(p_sha256)) then
    raise exception 'This has already been posted';
  end if;

  insert into photos (photographer_id, storage_path, sha256, source, taken_at, caption,
                      media_type, poster_path, duration_ms)
  values (me, p_storage_path, lower(p_sha256), p_source, p_taken_at, nullif(btrim(p_caption), ''),
          p_media_type, poster, case when p_media_type = 'video' then p_duration_ms end)
  returning id into new_id;

  insert into photo_subjects (photo_id, subject_id)
  select new_id, s from (select distinct unnest(p_subject_ids) as s) t;

  return new_id;
end $$;

grant execute on function public.submit_photo(text, text, text, timestamptz, uuid[], text, text, integer) to authenticated;
