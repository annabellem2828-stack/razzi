-- Chats list: unread markers, and a chat for every friend (people who follow
-- each other), even before anyone has said anything.

-- When you last opened each chat. Only you can see or change your own rows.
create table public.chat_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  other_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, other_id)
);
alter table public.chat_reads enable row level security;
create policy "your own read markers" on public.chat_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Opening a chat marks it read.
create or replace function public.mark_chat_read(p_other uuid) returns void
language sql security invoker set search_path = public as $$
  insert into chat_reads (user_id, other_id, read_at) values (auth.uid(), p_other, now())
  on conflict (user_id, other_id) do update set read_at = excluded.read_at
$$;

-- The newest message with each person, plus friends you haven't messaged yet
-- (body is null for those). unread: the newest message is theirs and arrived
-- after you last opened the chat. A new friend with no messages is never unread.
drop function if exists public.my_chats();
create function public.my_chats()
returns table (other_id uuid, body text, from_me boolean, created_at timestamptz, unread boolean)
language sql stable security invoker set search_path = public as $$
  with latest as (
    select distinct on (other_id) other_id, body, from_me, created_at
    from (
      select case when sender_id = auth.uid() then recipient_id else sender_id end as other_id,
             body, sender_id = auth.uid() as from_me, created_at
      from messages
      where auth.uid() in (sender_id, recipient_id)
    ) m
    order by other_id, created_at desc
  ),
  friends as (
    select a.followee_id as other_id, greatest(a.created_at, b.created_at) as created_at
    from follows a
    join follows b on b.follower_id = a.followee_id and b.followee_id = a.follower_id and b.status = 'accepted'
    where a.follower_id = auth.uid() and a.status = 'accepted'
  ),
  chats as (
    select other_id, body, from_me, created_at from latest
    union all
    select f.other_id, null, false, f.created_at from friends f
    where not exists (select 1 from latest l where l.other_id = f.other_id)
  )
  select c.other_id, c.body, c.from_me, c.created_at,
         (c.body is not null and not c.from_me and (r.read_at is null or r.read_at < c.created_at)) as unread
  from chats c
  left join chat_reads r on r.user_id = auth.uid() and r.other_id = c.other_id
  where not public.blocked_between(auth.uid(), c.other_id)
  order by c.created_at desc
$$;
