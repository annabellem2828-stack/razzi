-- Rolls (photo albums you make yourself), the film grain look on razzis, and
-- razzis shown in chat.
--
-- Rolls are separate from razzis. A razzi is a photo someone else took of you,
-- taken in the moment and approved by you. A roll is an album you put together
-- from any of your own photos: film scans, old camera roll photos, anything.
-- Rolls live on your own profile and show up in your followers' feeds.

------------------------------------------------------------------------------
-- Film grain: the photographer can mark a razzi to be shown with the film look.

alter table public.photos
  add column filter text check (filter in ('film'));

-- Set right after submit_photo, while nobody has decided on it yet.
create function public.set_photo_filter(p_photo_id uuid, p_filter text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_filter is not null and p_filter <> 'film' then
    raise exception 'Unknown filter';
  end if;
  update photos set filter = p_filter
  where id = p_photo_id
    and photographer_id = auth.uid()
    and deleted_at is null
    and not exists (select 1 from photo_subjects s
                    where s.photo_id = p_photo_id and s.status <> 'pending');
  if not found then
    raise exception 'You can only change the look of your own photo before anyone decides on it';
  end if;
end $$;

grant execute on function public.set_photo_filter(uuid, text) to authenticated;

------------------------------------------------------------------------------
-- Razzis between you and one other person, for the chat: ones you took of
-- them and ones they took of you, with where each one stands.

create function public.chat_razzis(p_other uuid)
returns table (
  photo_id uuid, photographer_id uuid, subject_id uuid, status text,
  created_at timestamptz, decided_at timestamptz,
  storage_path text, poster_path text, media_type text, filter text
)
language sql stable security definer set search_path = public as $$
  select s.photo_id, p.photographer_id, s.subject_id, s.status, p.created_at, s.decided_at,
         -- the file is gone once a razzi is declined, so no path then
         case when p.deleted_at is null then p.storage_path end,
         case when p.deleted_at is null then p.poster_path end,
         p.media_type, p.filter
  from photo_subjects s join photos p on p.id = s.photo_id
  where auth.uid() is not null
    and p_other is not null and p_other <> auth.uid()
    and ((p.photographer_id = auth.uid() and s.subject_id = p_other)
         or (p.photographer_id = p_other and s.subject_id = auth.uid()))
    and not public.blocked_between(auth.uid(), p_other)
  order by p.created_at desc
  limit 60
$$;

grant execute on function public.chat_razzis(uuid) to authenticated;

------------------------------------------------------------------------------
-- Rolls

create table public.rolls (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text check (char_length(name) <= 60),
  -- free text, all optional: 'Jun 2026', 'Contax T2'
  shot_date text check (char_length(shot_date) <= 30),
  camera text check (char_length(camera) <= 40),
  created_at timestamptz not null default now()
);

create index rolls_owner_idx on public.rolls (owner_id, created_at desc);

create table public.roll_photos (
  id uuid primary key default gen_random_uuid(),
  roll_id uuid not null references public.rolls (id) on delete cascade,
  storage_path text not null unique,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index roll_photos_roll_idx on public.roll_photos (roll_id, position);

-- Which rolls you've opened, so the feed can dim them and move them to the back.
create table public.roll_opens (
  user_id uuid not null references public.profiles (id) on delete cascade,
  roll_id uuid not null references public.rolls (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (user_id, roll_id)
);

create index roll_opens_roll_idx on public.roll_opens (roll_id);

alter table public.rolls enable row level security;
alter table public.roll_photos enable row level security;
alter table public.roll_opens enable row level security;

-- You see your own rolls, and the rolls of people you follow (accepted).
create function public.can_view_roll(p_roll_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rolls r
    where r.id = p_roll_id
      and (r.owner_id = auth.uid()
           or (is_follower(auth.uid(), r.owner_id) and not blocked_between(auth.uid(), r.owner_id)))
  )
$$;

revoke execute on function public.can_view_roll(uuid) from public, anon;
grant execute on function public.can_view_roll(uuid) to authenticated;

create policy "rolls are visible per can_view_roll"
  on public.rolls for select to authenticated using (owner_id = auth.uid() or public.can_view_roll(id));
create policy "you can make rolls"
  on public.rolls for insert to authenticated with check (owner_id = auth.uid());
create policy "you can rename your rolls"
  on public.rolls for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "you can delete your rolls"
  on public.rolls for delete to authenticated using (owner_id = auth.uid());

create policy "roll photos are visible with the roll"
  on public.roll_photos for select to authenticated
  using (exists (select 1 from rolls r where r.id = roll_id and r.owner_id = auth.uid())
         or public.can_view_roll(roll_id));
create policy "you can add photos to your rolls"
  on public.roll_photos for insert to authenticated
  with check (
    exists (select 1 from rolls r where r.id = roll_id and r.owner_id = auth.uid())
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and split_part(storage_path, '/', 2) = 'rolls'
  );
create policy "you can remove photos from your rolls"
  on public.roll_photos for delete to authenticated
  using (exists (select 1 from rolls r where r.id = roll_id and r.owner_id = auth.uid()));

create policy "you see your own opens"
  on public.roll_opens for select to authenticated using (user_id = auth.uid());
create policy "you can open rolls you can see"
  on public.roll_opens for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_roll(roll_id));

-- A roll holds at most 36 photos, like a roll of film.
create function public.limit_roll_size() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from roll_photos where roll_id = new.roll_id) >= 36 then
    raise exception 'A roll can hold up to 36 photos';
  end if;
  return new;
end $$;

revoke execute on function public.limit_roll_size() from public, anon, authenticated;

create trigger roll_photos_limit before insert on public.roll_photos
  for each row execute function public.limit_roll_size();

-- Rolls this week from people you follow, newest first, with whether you've
-- opened each one, its photo count and its first few photos.
create function public.rolls_feed()
returns table (roll_id uuid, owner_id uuid, name text, shot_date text, camera text,
               created_at timestamptz, photo_count integer, opened boolean, cover_paths text[])
language sql stable security definer set search_path = public as $$
  select r.id, r.owner_id, r.name, r.shot_date, r.camera, r.created_at,
         (select count(*)::int from roll_photos rp where rp.roll_id = r.id),
         exists (select 1 from roll_opens o where o.roll_id = r.id and o.user_id = auth.uid()),
         array(select rp.storage_path from roll_photos rp where rp.roll_id = r.id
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

grant execute on function public.rolls_feed() to authenticated;

------------------------------------------------------------------------------
-- Storage: roll photos sit in your own folder under rolls/ in the photos
-- bucket. You can already upload there; now followers can read them too.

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
      or exists (select 1 from public.roll_photos rp
                 where rp.storage_path = name and public.can_view_roll(rp.roll_id))
      -- so a subject who declined can delete the file (delete needs select)
      or public.is_my_deleted_photo_file(name)
    )
  );

-- Roll photos also go when the account is deleted.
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
  select 'photos'::text, rp.storage_path
  from roll_photos rp join rolls r on r.id = rp.roll_id
  where r.owner_id = p_user
  union all
  select 'avatars'::text, o.name
  from storage.objects o
  where o.bucket_id = 'avatars' and (storage.foldername(o.name))[1] = p_user::text
$$;

revoke execute on function public.account_files(uuid) from public, anon, authenticated;
grant execute on function public.account_files(uuid) to service_role;

-- Signed-out visitors can't call the new functions.
revoke execute on function public.chat_razzis(uuid) from public, anon;
revoke execute on function public.rolls_feed() from public, anon;
revoke execute on function public.set_photo_filter(uuid, text) from public, anon;
