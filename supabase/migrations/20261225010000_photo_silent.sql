-- A video can be posted without sound: the photographer picks "no sound" before sending.
alter table public.photos add column silent boolean not null default false;

create function public.set_photo_silent(p_photo_id uuid, p_silent boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update photos set silent = coalesce(p_silent, false)
  where id = p_photo_id
    and photographer_id = auth.uid()
    and deleted_at is null
    and not exists (select 1 from photo_subjects s
                    where s.photo_id = p_photo_id and s.status <> 'pending');
  if not found then
    raise exception 'You can only change the sound on your own video before anyone decides on it';
  end if;
end $$;
revoke execute on function public.set_photo_silent(uuid, boolean) from public, anon;
grant execute on function public.set_photo_silent(uuid, boolean) to authenticated;
