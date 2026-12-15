-- Captions and comments.
-- The caption is the photographer's own words. The app shows it after the
-- names of the people in the photo ("@maya caught mid-laugh…"), so the names
-- always match who approved it.

alter table public.photos
  add column caption text check (char_length(caption) <= 300);

-- submit_photo gains a caption. Same rules as before.
drop function public.submit_photo(text, text, text, timestamptz, uuid[]);

create or replace function public.submit_photo(
  p_storage_path text,
  p_sha256 text,
  p_source text,
  p_taken_at timestamptz,
  p_subject_ids uuid[],
  p_caption text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  subject uuid;
  new_id uuid;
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

  -- The freshness check. The server's clock decides, not the phone's.
  if p_taken_at > now() + clock_skew_allowance() then
    raise exception 'Photo time is in the future; check your phone''s clock';
  end if;
  if p_taken_at < now() - freshness_window() then
    raise exception 'Photo is older than 5 minutes';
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
    -- You can snap someone only if you follow them (accepted, for private accounts).
    if not is_follower(me, subject) or blocked_between(me, subject) then
      raise exception 'You can only tag people you follow';
    end if;
  end loop;

  if exists (select 1 from photos where sha256 = lower(p_sha256)) then
    raise exception 'This photo has already been posted';
  end if;

  insert into photos (photographer_id, storage_path, sha256, source, taken_at, caption)
  values (me, p_storage_path, lower(p_sha256), p_source, p_taken_at, nullif(btrim(p_caption), ''))
  returning id into new_id;

  insert into photo_subjects (photo_id, subject_id)
  select new_id, s from (select distinct unnest(p_subject_ids) as s) t;

  return new_id;
end $$;

------------------------------------------------------------------------------
-- Comments
------------------------------------------------------------------------------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index comments_photo_idx on public.comments (photo_id, created_at);

alter table public.comments enable row level security;

-- Comments are only for photos someone approved onto a profile.
create or replace function public.is_live_photo(p_photo_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from photo_subjects
                 where photo_id = p_photo_id and status = 'approved')
$$;

create policy "comments are visible with the photo"
  on public.comments for select to authenticated
  using (public.can_view_photo(photo_id));

create policy "you can comment on live photos you can see"
  on public.comments for insert to authenticated
  with check (user_id = auth.uid()
              and public.can_view_photo(photo_id)
              and public.is_live_photo(photo_id));

-- You can delete your own comments; the people in the photo and the
-- photographer can delete any comment on it.
create policy "delete own comments, or any on your photo"
  on public.comments for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.photos p where p.id = photo_id and p.photographer_id = auth.uid())
    or exists (select 1 from public.photo_subjects s
               where s.photo_id = comments.photo_id and s.subject_id = auth.uid() and s.status = 'approved')
  );

-- Likes also only for live photos.
drop policy "you can like photos you can see" on public.likes;
create policy "you can like live photos you can see"
  on public.likes for insert to authenticated
  with check (user_id = auth.uid()
              and public.can_view_photo(photo_id)
              and public.is_live_photo(photo_id));
