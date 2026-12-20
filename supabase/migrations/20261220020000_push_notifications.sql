-- Push notifications: each phone registers an Expo push token, and the database
-- sends a push through Expo's push service when something happens to you.

do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available here; pushes are skipped';
end $$;

create table public.push_tokens (
  token text primary key check (token ~ '^(Exponent|Expo)PushToken\[.+\]$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

create policy "see your own push tokens" on public.push_tokens for select to authenticated
  using (user_id = auth.uid());
create policy "delete your own push tokens" on public.push_tokens for delete to authenticated
  using (user_id = auth.uid());

-- A phone hands its token to whoever is signed in on it now (a token moves
-- between accounts when you switch), so registering goes through this function.
create or replace function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;
revoke execute on function public.register_push_token(text) from public, anon;
grant execute on function public.register_push_token(text) to authenticated;

-- Sends one push to every phone of a person. Does nothing where pg_net is missing.
create or replace function public.send_push(p_user uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  msgs jsonb;
begin
  if to_regnamespace('net') is null then return; end if;
  select jsonb_agg(jsonb_build_object(
           'to', token, 'title', p_title, 'body', p_body, 'sound', 'default',
           'data', jsonb_build_object('url', p_url)))
    into msgs from public.push_tokens where user_id = p_user;
  if msgs is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', msgs,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
end $$;
revoke execute on function public.send_push(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.handle_name(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select '@' || username from public.profiles where id = p_id
$$;
revoke execute on function public.handle_name(uuid) from public, anon, authenticated;

-- Someone razzied you.
create or replace function public.push_new_razzi() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select photographer_id into who from public.photos where id = new.photo_id;
  if new.status = 'pending' then
    perform public.send_push(new.subject_id, public.handle_name(who) || ' razzied you',
                             'Approve it to put it on your profile.', '/(tabs)/inbox');
  end if;
  return new;
end $$;
create trigger photo_subjects_push_new after insert on public.photo_subjects
  for each row execute function public.push_new_razzi();

-- Your razzi was approved.
create or replace function public.push_razzi_approved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if new.status = 'approved' and old.status = 'pending' then
    select photographer_id into who from public.photos where id = new.photo_id;
    perform public.send_push(who, public.handle_name(new.subject_id) || ' approved your razzi',
                             'It''s on their profile now.', '/photo/' || new.photo_id);
  end if;
  return new;
end $$;
create trigger photo_subjects_push_approved after update of status on public.photo_subjects
  for each row execute function public.push_razzi_approved();

-- New message.
create or replace function public.push_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push(new.recipient_id, public.handle_name(new.sender_id),
                           left(new.body, 140), '/chat/' || new.sender_id);
  return new;
end $$;
create trigger messages_push after insert on public.messages
  for each row execute function public.push_message();

-- Follow requests and new followers.
create or replace function public.push_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' then
    perform public.send_push(new.followee_id, public.handle_name(new.follower_id) || ' wants to follow you',
                             'Tap to accept or decline.', '/(tabs)/inbox');
  else
    perform public.send_push(new.followee_id, public.handle_name(new.follower_id) || ' followed you',
                             '', '/user/' || (select username from public.profiles where id = new.follower_id));
  end if;
  return new;
end $$;
create trigger follows_push after insert on public.follows
  for each row execute function public.push_follow();

revoke execute on function public.push_new_razzi(), public.push_razzi_approved(),
  public.push_message(), public.push_follow() from public, anon, authenticated;
