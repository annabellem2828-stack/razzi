-- Razzin (the explore page), creator accounts and brand accounts.
--
-- person:  the default.
-- creator: a public account that chooses to show on Razzin to people who
--          don't follow it yet. Can't be private.
-- brand:   like a creator, and anyone can tag it in a razzi (the brand still
--          approves). Only Razzi can make an account a brand, after checking
--          it's really that brand, so nobody can pretend to be one.
alter table public.profiles add column account_type text not null default 'person'
  check (account_type in ('person', 'creator', 'brand'));
alter table public.profiles add constraint public_if_creator_or_brand
  check (account_type = 'person' or not is_private);

create or replace function public.guard_account_type() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated'
     and new.account_type is distinct from old.account_type
     and 'brand' in (new.account_type, old.account_type) then
    raise exception 'Brand accounts are set up by Razzi';
  end if;
  return new;
end $$;
create trigger profiles_guard_account_type before update of account_type on public.profiles
  for each row execute function public.guard_account_type();

create or replace function public.is_brand(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_id and account_type = 'brand')
$$;

-- On Razzin: a public creator or brand account.
create or replace function public.is_discoverable(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles
                 where id = p_id and account_type in ('creator', 'brand') and not is_private)
$$;

-- Photos approved onto a creator's or brand's profile are public to everyone
-- signed in (that's what those accounts are for). Everything else is as before.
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
                     and not blocked_between(auth.uid(), s.subject_id)
                     and (is_follower(auth.uid(), s.subject_id)
                          or is_follower(auth.uid(), p.photographer_id)
                          or is_discoverable(s.subject_id)))
      )
  )
$$;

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
    -- You can snap someone only if you follow them (accepted, for private
    -- accounts). Brands are the exception: anyone can tag a brand, and the
    -- brand still approves it like anyone else.
    if blocked_between(me, subject) or not (is_follower(me, subject) or is_brand(subject)) then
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

-- Razzin: recent razzis on creators' and brands' profiles that you don't
-- follow yet, most liked in the last week first.
create or replace function public.razzin_feed()
returns table (photo_id uuid, subject_id uuid)
language sql stable security definer set search_path = public as $$
  select s.photo_id, s.subject_id
  from photo_subjects s
  join photos p on p.id = s.photo_id
  where auth.uid() is not null
    and s.status = 'approved' and p.deleted_at is null
    and p.created_at > now() - interval '30 days'
    and is_discoverable(s.subject_id)
    and s.subject_id <> auth.uid()
    and not is_follower(auth.uid(), s.subject_id)
    and not blocked_between(auth.uid(), s.subject_id)
    and not blocked_between(auth.uid(), p.photographer_id)
  order by (select count(*) from likes l where l.photo_id = p.id and l.created_at > now() - interval '7 days') desc,
           p.created_at desc
  limit 50
$$;
