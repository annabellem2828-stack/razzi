-- Updates: besides declines, tell the photographer when someone adds their razzi to their profile.
create or replace function public.razzi_updates(p_other uuid default null)
returns table (photo_id uuid, photographer_id uuid, subject_id uuid, status text, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.photo_id, p.photographer_id, s.subject_id, s.status, s.decided_at
  from photo_subjects s join photos p on p.id = s.photo_id
  where auth.uid() is not null
    and (
      -- declines: both sides see them
      (s.status = 'declined' and (p.photographer_id = auth.uid() or s.subject_id = auth.uid()))
      -- approvals: the photographer hears about it (the person in it already knows)
      or (s.status = 'approved' and s.decided_at is not null and p.photographer_id = auth.uid()
          and s.subject_id <> auth.uid())
    )
    and (p_other is null or p_other in (p.photographer_id, s.subject_id))
    and not public.blocked_between(p.photographer_id, s.subject_id)
  order by s.decided_at desc
  limit 100
$$;

grant execute on function public.razzi_updates(uuid) to authenticated;
