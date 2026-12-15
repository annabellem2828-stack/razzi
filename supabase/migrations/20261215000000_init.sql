-- Razzi: initial schema.
-- Your profile is made only of photos other people take of you, and nothing shows
-- until you approve it. Every rule that matters is enforced here, in the
-- database, so a modified app can't skip it.

-- How old a photo may be when it is submitted.
create or replace function public.freshness_window() returns interval
language sql immutable as $$ select interval '5 minutes' $$;

-- Allowed difference between the phone's clock and the server's clock when a
-- photo claims to be from the future.
create or replace function public.clock_skew_allowance() returns interval
language sql immutable as $$ select interval '60 seconds' $$;

------------------------------------------------------------------------------
-- Profiles
------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  -- Private accounts approve each follower; public accounts are followed instantly.
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are readable by signed-in users"
  on public.profiles for select to authenticated using (true);
create policy "you can create your own profile"
  on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "you can update your own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

------------------------------------------------------------------------------
-- Blocks
------------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

alter table public.blocks enable row level security;

create policy "you see your own blocks"
  on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy "you can block"
  on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "you can unblock"
  on public.blocks for delete to authenticated using (blocker_id = auth.uid());

-- True when either person blocked the other. Security definer because you
-- can't see blocks other people made.
create or replace function public.blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- Blocking someone also ends follows in both directions.
create or replace function public.end_follows_on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;

create trigger blocks_end_follows after insert on public.blocks
  for each row execute function public.end_follows_on_block();

------------------------------------------------------------------------------
-- Follows. Following a public account is instant; a private account gets a
-- follow request to accept. Any (accepted) follower can snap you and see your
-- profile; you still approve every photo of you.
------------------------------------------------------------------------------
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create index follows_followee_idx on public.follows (followee_id, status);

alter table public.follows enable row level security;

create policy "you see follows you are part of"
  on public.follows for select to authenticated
  using (auth.uid() in (follower_id, followee_id));
create policy "you can ask to follow"
  on public.follows for insert to authenticated
  with check (follower_id = auth.uid()
              and not public.blocked_between(auth.uid(), followee_id));

-- The server decides whether a new follow is a request or instant.
create or replace function public.set_follow_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.status := case when (select is_private from profiles where id = new.followee_id)
                     then 'pending' else 'accepted' end;
  return new;
end $$;

create trigger follows_set_status before insert on public.follows
  for each row execute function public.set_follow_status();

-- Going public accepts everyone who was waiting.
create or replace function public.accept_requests_when_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_private and not new.is_private then
    update follows set status = 'accepted' where followee_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
-- (trigger on profiles is created after the follows table exists)
create trigger profiles_accept_requests_when_public after update of is_private on public.profiles
  for each row execute function public.accept_requests_when_public();

create policy "the person asked can accept"
  on public.follows for update to authenticated
  using (followee_id = auth.uid()) with check (status = 'accepted');
create policy "either side can end a follow"
  on public.follows for delete to authenticated
  using (auth.uid() in (follower_id, followee_id));

-- True when follower's request to follow followee was accepted.
create or replace function public.is_follower(follower uuid, followee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from follows
    where follower_id = follower and followee_id = followee and status = 'accepted'
  )
$$;

------------------------------------------------------------------------------
-- Photos
------------------------------------------------------------------------------
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  photographer_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  -- SHA-256 of the original image, so the same photo can't be posted twice.
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  -- 'razzi_camera' = taken in the app, 'camera_roll' = picked from Photos.
  source text not null check (source in ('razzi_camera', 'camera_roll')),
  taken_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- Set when every subject declined; the image file is removed and the row
  -- stays only as a record that the hash was used.
  deleted_at timestamptz
);

create table public.photo_subjects (
  photo_id uuid not null references public.photos (id) on delete cascade,
  subject_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined', 'removed')),
  decided_at timestamptz,
  primary key (photo_id, subject_id)
);

create index photo_subjects_subject_idx on public.photo_subjects (subject_id, status);

alter table public.photos enable row level security;
alter table public.photo_subjects enable row level security;

-- Who can see a photo:
--   * the photographer and the people tagged in it, while it is not deleted;
--   * followers of someone who approved it onto their profile;
--   * followers of the photographer, once someone approved it ("Taken by me").
create or replace function public.can_view_photo(p_photo_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from photos p
    where p.id = p_photo_id and p.deleted_at is null
      and (
        p.photographer_id = auth.uid()
        or exists (select 1 from photo_subjects s
                   where s.photo_id = p.id and s.subject_id = auth.uid()
                     and s.status in ('pending', 'approved'))
        or exists (select 1 from photo_subjects s
                   where s.photo_id = p.id and s.status = 'approved'
                     and (is_follower(auth.uid(), s.subject_id)
                          or is_follower(auth.uid(), p.photographer_id)))
      )
  )
$$;

create policy "photos are visible per can_view_photo"
  on public.photos for select to authenticated
  using (public.can_view_photo(id));

create policy "photo tags are visible with the photo"
  on public.photo_subjects for select to authenticated
  using (
    public.can_view_photo(photo_id)
    and (status = 'approved'
         or subject_id = auth.uid()
         or exists (select 1 from photos p
                    where p.id = photo_id and p.photographer_id = auth.uid()))
  );

-- No direct inserts or updates: photos go in through submit_photo() and
-- decisions through decide_photo(), which check the rules.

create policy "photographers can delete their photos"
  on public.photos for delete to authenticated
  using (photographer_id = auth.uid());

------------------------------------------------------------------------------
-- Likes and reports
------------------------------------------------------------------------------
create table public.likes (
  photo_id uuid not null references public.photos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);

alter table public.likes enable row level security;

create policy "likes are visible with the photo"
  on public.likes for select to authenticated using (public.can_view_photo(photo_id));
create policy "you can like photos you can see"
  on public.likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_photo(photo_id));
create policy "you can unlike"
  on public.likes for delete to authenticated using (user_id = auth.uid());

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  photo_id uuid references public.photos (id) on delete set null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

create policy "you can file reports"
  on public.reports for insert to authenticated with check (reporter_id = auth.uid());

------------------------------------------------------------------------------
-- submit_photo: the 5-minute rule and the followers-only rule
------------------------------------------------------------------------------
create or replace function public.submit_photo(
  p_storage_path text,
  p_sha256 text,
  p_source text,
  p_taken_at timestamptz,
  p_subject_ids uuid[]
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
    if not is_follower(me, subject) then
      raise exception 'You can only tag people you follow';
    end if;
    if exists (select 1 from blocks
               where (blocker_id = subject and blocked_id = me)
                  or (blocker_id = me and blocked_id = subject)) then
      raise exception 'You can only tag people you follow';
    end if;
  end loop;

  if exists (select 1 from photos where sha256 = lower(p_sha256)) then
    raise exception 'This photo has already been posted';
  end if;

  insert into photos (photographer_id, storage_path, sha256, source, taken_at)
  values (me, p_storage_path, lower(p_sha256), p_source, p_taken_at)
  returning id into new_id;

  insert into photo_subjects (photo_id, subject_id)
  select new_id, s from (select distinct unnest(p_subject_ids) as s) t;

  return new_id;
end $$;

------------------------------------------------------------------------------
-- decide_photo: approve, decline, or later remove a photo of you
------------------------------------------------------------------------------
-- p_decision: 'approved', 'declined' or 'removed'.
-- Returns the storage path when the photo is no longer wanted by anyone, so
-- the app can delete the image file (allowed by the storage policy below).
create or replace function public.decide_photo(p_photo_id uuid, p_decision text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  current_status text;
  path text;
begin
  if p_decision not in ('approved', 'declined', 'removed') then
    raise exception 'Unknown decision';
  end if;

  select status into current_status from photo_subjects
  where photo_id = p_photo_id and subject_id = me
  for update;

  if current_status is null then
    raise exception 'You are not tagged in this photo';
  end if;
  if p_decision in ('approved', 'declined') and current_status <> 'pending' then
    raise exception 'Already decided';
  end if;
  if p_decision = 'removed' and current_status <> 'approved' then
    raise exception 'Only photos on your profile can be removed';
  end if;

  update photo_subjects set status = p_decision, decided_at = now()
  where photo_id = p_photo_id and subject_id = me;

  -- Nobody tagged still wants it: mark it deleted and hand back the file path.
  if not exists (select 1 from photo_subjects
                 where photo_id = p_photo_id and status in ('pending', 'approved')) then
    update photos set deleted_at = now()
    where id = p_photo_id and deleted_at is null
    returning storage_path into path;
    return path;
  end if;

  return null;
end $$;

------------------------------------------------------------------------------
-- Storage: a private bucket. Files live at photos/<photographer id>/<uuid>.jpg
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg'])
on conflict (id) do nothing;

-- True when this file belongs to a photo of me that nobody wants any more.
-- Security definer because deleted photos are hidden by the photos policy.
create or replace function public.is_my_deleted_photo_file(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from photos p
                 join photo_subjects s on s.photo_id = p.id
                 where p.storage_path = p_name
                   and p.deleted_at is not null
                   and s.subject_id = auth.uid())
$$;

create policy "upload into your own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'photos'
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "read images you are allowed to see"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      -- your own uploads (needed before submit_photo links them)
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.photos p
                 where p.storage_path = name and public.can_view_photo(p.id))
      -- so a subject who declined can delete the file (delete needs select)
      or public.is_my_deleted_photo_file(name)
    )
  );

create policy "delete your uploads or declined photos of you"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_my_deleted_photo_file(name)
    )
  );
