-- Removed posts: taking a photo off your profile no longer deletes it. It moves
-- to "Removed posts" in Settings, where you can put it back.

-- You can still see photos you removed from your profile (nobody else can).
create or replace function public.can_view_photo(p_photo_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from photos p
    where p.id = p_photo_id and p.deleted_at is null
      and (
        p.photographer_id = auth.uid()
        or exists (select 1 from photo_subjects s
                   where s.photo_id = p.id and s.subject_id = auth.uid()
                     and s.status in ('pending', 'approved', 'removed'))
        or exists (select 1 from photo_subjects s
                   where s.photo_id = p.id and s.status = 'approved'
                     and not blocked_between(auth.uid(), s.subject_id)
                     and (is_follower(auth.uid(), s.subject_id)
                          or is_follower(auth.uid(), p.photographer_id)
                          or is_discoverable(s.subject_id)))
      )
  )
$$;

-- Same as before, except a removed photo is kept (not deleted) so it can be restored.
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

  -- Nobody tagged still wants it (or might restore it): mark it deleted and hand back the file path.
  if not exists (select 1 from photo_subjects
                 where photo_id = p_photo_id and status in ('pending', 'approved', 'removed')) then
    update photos set deleted_at = now()
    where id = p_photo_id and deleted_at is null
    returning storage_path into path;
    return path;
  end if;

  return null;
end $$;

-- Put a removed photo back on your profile.
create or replace function public.restore_photo(p_photo_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update photo_subjects set status = 'approved', decided_at = now()
  where photo_id = p_photo_id and subject_id = auth.uid() and status = 'removed';
  if not found then
    raise exception 'That photo is not in your removed posts';
  end if;
end $$;

grant execute on function public.restore_photo(uuid) to authenticated;
