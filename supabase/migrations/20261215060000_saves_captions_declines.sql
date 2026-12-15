-- Saved posts, "add to profile without caption", and decline notices.

-- Posts you saved from the Feed. Private: only you see your saves.
create table public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  photo_id uuid not null references public.photos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, photo_id)
);
alter table public.saves enable row level security;
create policy "see your own saves" on public.saves for select to authenticated
  using (user_id = auth.uid());
create policy "save posts you can see" on public.saves for insert to authenticated
  with check (user_id = auth.uid() and public.is_live_photo(photo_id) and public.can_view_photo(photo_id));
create policy "unsave your own saves" on public.saves for delete to authenticated
  using (user_id = auth.uid());

-- The person in a photo can put it on their profile without the photographer's caption.
alter table public.photo_subjects add column hide_caption boolean not null default false;

create or replace function public.approve_photo(p_photo_id uuid, p_hide_caption boolean default false)
returns text
language plpgsql security definer set search_path = public as $$
begin
  update photo_subjects set hide_caption = coalesce(p_hide_caption, false)
  where photo_id = p_photo_id and subject_id = auth.uid() and status = 'pending';
  return public.decide_photo(p_photo_id, 'approved');
end $$;

-- Declined razzis between you and other people, newest first: ones you
-- declined, and ones taken by you that someone declined. Optionally only with
-- one person (for a chat). No image or caption, just who, whose and when.
create or replace function public.razzi_declines(p_other uuid default null)
returns table (photo_id uuid, photographer_id uuid, subject_id uuid, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.photo_id, p.photographer_id, s.subject_id, s.decided_at
  from photo_subjects s join photos p on p.id = s.photo_id
  where s.status = 'declined'
    and auth.uid() is not null
    and (p.photographer_id = auth.uid() or s.subject_id = auth.uid())
    and (p_other is null or p_other in (p.photographer_id, s.subject_id))
    and not public.blocked_between(p.photographer_id, s.subject_id)
  order by s.decided_at desc
  limit 100
$$;
