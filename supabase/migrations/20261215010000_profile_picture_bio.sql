-- Profile picture, bio, profile layout and profile counts.
-- The profile picture must be a photo someone else took of you that you approved,
-- so even your picture is taken by someone else.

alter table public.profiles
  add column bio text check (char_length(bio) <= 160),
  add column avatar_photo_id uuid references public.photos (id) on delete set null,
  -- Photos across on the profile: 3 = Grid, 2 = Big, 1 = Stack.
  add column profile_layout smallint not null default 3 check (profile_layout in (1, 2, 3));

create or replace function public.check_avatar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.avatar_photo_id is not null
     and new.avatar_photo_id is distinct from old.avatar_photo_id
     and not exists (select 1 from photo_subjects
                     where photo_id = new.avatar_photo_id
                       and subject_id = new.id
                       and status = 'approved') then
    raise exception 'Your profile picture must be an approved photo of you';
  end if;
  return new;
end $$;

create trigger profiles_check_avatar before insert or update of avatar_photo_id on public.profiles
  for each row execute function public.check_avatar();

-- Removing a photo from your profile also clears it as your profile picture.
create or replace function public.clear_avatar_on_remove() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'approved' and new.status <> 'approved' then
    update profiles set avatar_photo_id = null
    where id = new.subject_id and avatar_photo_id = new.photo_id;
  end if;
  return new;
end $$;

create trigger photo_subjects_clear_avatar after update of status on public.photo_subjects
  for each row execute function public.clear_avatar_on_remove();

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
