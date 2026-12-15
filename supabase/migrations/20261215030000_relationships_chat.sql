-- "You & them" counts and one-to-one chat.

-- How many live, approved photos each of you took of the other, and when the
-- first one was taken. Always from the point of view of the signed-in user.
create or replace function public.relationship_stats(p_other uuid)
returns table (they_snapped_me int, i_snapped_them int, first_snap timestamptz)
language sql stable security definer set search_path = public as $$
  with pairs as (
    select p.photographer_id, s.subject_id, p.created_at
    from photos p join photo_subjects s on s.photo_id = p.id
    where s.status = 'approved' and p.deleted_at is null
      and ((p.photographer_id = p_other and s.subject_id = auth.uid())
        or (p.photographer_id = auth.uid() and s.subject_id = p_other))
  )
  select
    (select count(*)::int from pairs where photographer_id = p_other),
    (select count(*)::int from pairs where photographer_id = auth.uid()),
    (select min(created_at) from pairs)
  where auth.uid() is not null and not blocked_between(auth.uid(), p_other)
$$;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index messages_pair_idx on public.messages
  (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
alter table public.messages enable row level security;

-- Only the two people in a chat can read it.
create policy "read your own chats" on public.messages for select to authenticated
  using (auth.uid() in (sender_id, recipient_id));

-- You can message someone when at least one of you follows the other and
-- neither has blocked the other.
create policy "message people you're connected to" on public.messages for insert to authenticated
  with check (sender_id = auth.uid()
              and not public.blocked_between(sender_id, recipient_id)
              and (public.is_follower(sender_id, recipient_id) or public.is_follower(recipient_id, sender_id)));

-- You can unsend your own messages.
create policy "unsend your own messages" on public.messages for delete to authenticated
  using (sender_id = auth.uid());

-- Newest message with each person, for the Chats list.
create or replace function public.my_chats()
returns table (other_id uuid, body text, from_me boolean, created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select distinct on (other_id) other_id, body, from_me, created_at
  from (
    select case when sender_id = auth.uid() then recipient_id else sender_id end as other_id,
           body, sender_id = auth.uid() as from_me, created_at
    from messages
    where auth.uid() in (sender_id, recipient_id)
  ) m
  where not public.blocked_between(auth.uid(), other_id)
  order by other_id, created_at desc
$$;

-- Live updates in the chat screen, when Supabase Realtime is available.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
