-- Step 3. Your crew: who trained today, invite links and notifications.
-- Only adds things and tightens two rules, so version 1.0 keeps working.
begin;

-- 1. A new request always starts unanswered. Before, the sender could mark it accepted themselves.
create or replace function public.fill_buddy_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.status := 'pending';
  if new.to_user_id is not null then
    select u.email into new.to_user_email from auth.users u where u.id = new.to_user_id;
  else
    select u.id into new.to_user_id from auth.users u where lower(u.email) = lower(new.to_user_email) limit 1;
  end if;
  return new;
end $$;

-- 2. Who is in someone's crew: an accepted request either way, and nobody blocked. Server only.
create or replace function public.crew_of(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct x.id from (
    select r.to_user_id as id from public.buddy_requests r where r.from_user_id = p_user and r.status = 'accepted'
    union all
    select r.from_user_id from public.buddy_requests r where r.to_user_id = p_user and r.status = 'accepted'
  ) x
  where x.id is not null and x.id <> p_user and not exists (
    select 1 from public.blocked_users b
    where (b.user_id = p_user and b.blocked_user_id = x.id) or (b.user_id = x.id and b.blocked_user_id = p_user))
$$;

create or replace function public.in_my_crew(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user in (select public.crew_of(auth.uid()))
$$;

-- 3. Days with the whole checklist done. The ticks themselves stay on the phone.
create table if not exists public.locked_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  locked_in boolean not null default true,
  unique (user_id, date)
);
alter table public.locked_days enable row level security;
revoke all on public.locked_days from anon, authenticated;
grant select, insert, update, delete on public.locked_days to authenticated;
drop policy if exists "Own locked days" on public.locked_days;
create policy "Own locked days" on public.locked_days for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Surfing or a walk is movement, not a training day
create or replace function public.trained_on(p_user uuid, p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workouts w where w.user_id = p_user and w.date = p_date
    and not (w.workout_type = 'cardio' and coalesce(w.exercises, '[]') = '[]'))
$$;

-- Yes or no per person, and nothing else about their training. "Today" is the phone's date, so it can be a day off the server's.
create or replace function public.crew(p_today date)
returns table (id uuid, full_name text, profile_image text, trained boolean, locked_in boolean, week_days integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.profile_image,
    public.trained_on(p.id, p_today),
    exists (select 1 from public.locked_days l where l.user_id = p.id and l.date = p_today and l.locked_in),
    (select count(*)::int from generate_series(p_today - extract(dow from p_today)::int, p_today, interval '1 day') d
      where public.trained_on(p.id, d::date))
  from public.profiles p
  where p.id in (select public.crew_of(auth.uid())) and p_today between current_date - 1 and current_date + 1
  order by 4 desc, 5 desc, 6 desc, p.full_name
  limit 100
$$;

create or replace function public.leave_crew(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.buddy_requests
  where (from_user_id = auth.uid() and to_user_id = p_user) or (from_user_id = p_user and to_user_id = auth.uid())
$$;

-- 4. Invite links. One code per person, made the first time they share it.
create table if not exists public.invite_codes (
  code text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from anon, authenticated;

create or replace function public.my_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no I, O, 0 or 1
  random bytea := uuid_send(gen_random_uuid());
  made text := '';
  found_code text;
  i int;
begin
  if auth.uid() is null then return null; end if;
  foreach i in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
    made := made || substr(letters, get_byte(random, i) % 32 + 1, 1);
  end loop;
  insert into public.invite_codes (code, user_id) values (made, auth.uid()) on conflict (user_id) do nothing;
  select c.code into found_code from public.invite_codes c where c.user_id = auth.uid();
  return found_code;
end $$;

-- Whose code it is, so people can see who they are adding
create or replace function public.invite_from(p_code text)
returns table (id uuid, full_name text, profile_image text, already boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.profile_image, p.id in (select public.crew_of(auth.uid()))
  from public.invite_codes c join public.profiles p on p.id = c.user_id
  where c.code = upper(trim(p_code)) and auth.uid() is not null and c.user_id <> auth.uid() and not exists (
    select 1 from public.blocked_users b
    where (b.user_id = c.user_id and b.blocked_user_id = auth.uid()) or (b.user_id = auth.uid() and b.blocked_user_id = c.user_id))
$$;

create or replace function public.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  friend uuid;
  request uuid;
begin
  select f.id into friend from public.invite_from(p_code) f;
  if friend is null then return null; end if;
  if friend in (select public.crew_of(me)) then return friend; end if;
  select r.id into request from public.buddy_requests r
    where (r.from_user_id = friend and r.to_user_id = me) or (r.from_user_id = me and r.to_user_id = friend) limit 1;
  if request is null then
    insert into public.buddy_requests (from_user_id, to_user_id) values (friend, me) returning id into request;
  end if;
  update public.buddy_requests set status = 'accepted' where id = request;
  return friend;
end $$;

-- 5. Planning a workout with one person. Only the two of them can see it.
alter table public.workout_events add column if not exists invited_user_id uuid references auth.users(id) on delete cascade;
drop policy if exists "read events" on public.workout_events;
create policy "read events" on public.workout_events for select to authenticated
  using (invited_user_id is null or (select auth.uid()) in (creator_id, invited_user_id));
drop policy if exists "create events" on public.workout_events;
create policy "create events" on public.workout_events for insert to authenticated
  with check ((select auth.uid()) = creator_id and (invited_user_id is null or public.in_my_crew(invited_user_id)));

-- 6. Phones that get notifications, and what was sent. Server only.
create table if not exists public.devices (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists devices_user on public.devices (user_id);
create table if not exists public.pushes (
  to_user_id uuid not null references auth.users(id) on delete cascade,
  from_user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref text not null,
  created_at timestamptz not null default now(),
  primary key (to_user_id, from_user_id, kind, ref)
);
alter table public.devices enable row level security;
alter table public.pushes enable row level security;
revoke all on public.devices, public.pushes from anon, authenticated;

create or replace function public.save_device(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_token !~ '^[0-9a-fA-F]{64,200}$' then return; end if;
  insert into public.devices (token, user_id) values (lower(p_token), auth.uid())
    on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create or replace function public.remove_device(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices where token = lower(p_token) and user_id = auth.uid()
$$;

-- Checks that something really happened, notes it so nobody hears twice, and gives the phones to tell.
-- "trained": p_ref is the day. "request" and "accepted": the other person. "event": the event.
create or replace function public.take_pushes(p_from uuid, p_kind text, p_ref text)
returns table (token text, title text, body text, path text)
language plpgsql security definer set search_path = '' as $$
declare
  who text;
  people uuid[];
  mark text := p_ref;
begin
  select coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Someone') into who from public.profiles p where p.id = p_from;
  if p_kind = 'trained' then
    if p_ref::date not between current_date - 1 and current_date + 1 or not public.trained_on(p_from, p_ref::date) then return; end if;
    -- At most three of these a day, however big the crew is
    select array_agg(c) into people from public.crew_of(p_from) c
      where (select count(*) from public.pushes x where x.to_user_id = c and x.kind = 'trained' and x.created_at > now() - interval '20 hours') < 3;
  elsif p_kind = 'request' then
    select array_agg(distinct r.to_user_id) into people from public.buddy_requests r
      where r.from_user_id = p_from and r.to_user_id = p_ref::uuid and r.status = 'pending' and not exists (
        select 1 from public.blocked_users b
        where (b.user_id = r.to_user_id and b.blocked_user_id = p_from) or (b.user_id = p_from and b.blocked_user_id = r.to_user_id));
    mark := 'once';
  elsif p_kind = 'accepted' then
    select array_agg(c) into people from public.crew_of(p_from) c where c = p_ref::uuid;
    mark := 'once';
  elsif p_kind = 'event' then
    select array_agg(e.invited_user_id) into people from public.workout_events e
      where e.id = p_ref::uuid and e.creator_id = p_from and e.invited_user_id in (select public.crew_of(p_from));
  end if;

  return query
  with noted as (
    insert into public.pushes (to_user_id, from_user_id, kind, ref)
    select x, p_from, p_kind, mark from unnest(people) x
    on conflict do nothing returning to_user_id
  )
  select d.token,
    case p_kind
      when 'trained' then who || ' just trained'
      when 'accepted' then who || ' is in your crew'
      else who || ' wants to train with you' end,
    case p_kind
      when 'trained' then case when public.trained_on(n.to_user_id, p_ref::date) then 'You both trained today.' else 'Your turn.' end
      when 'accepted' then 'You''ll see when they train.'
      when 'event' then 'Open Tribe to see when and where.'
      else 'Open Tribe to answer.' end,
    case p_kind when 'request' then '/tribe?tab=people' when 'event' then '/tribe?tab=events' else '/' end
  from noted n join public.devices d on d.user_id = n.to_user_id;
end $$;

-- 7. Who may call what
revoke execute on function public.fill_buddy_request(), public.crew_of(uuid), public.trained_on(uuid, date), public.in_my_crew(uuid),
  public.crew(date), public.leave_crew(uuid), public.my_invite_code(), public.invite_from(text), public.accept_invite(text),
  public.save_device(text), public.remove_device(text), public.take_pushes(uuid, text, text) from public, anon, authenticated;
grant execute on function public.in_my_crew(uuid), public.crew(date), public.leave_crew(uuid), public.my_invite_code(),
  public.invite_from(text), public.accept_invite(text), public.save_device(text), public.remove_device(text) to authenticated;
grant execute on function public.take_pushes(uuid, text, text) to service_role;

create index if not exists workouts_user_date on public.workouts (user_id, date);
create index if not exists buddy_requests_from on public.buddy_requests (from_user_id);
create index if not exists buddy_requests_to on public.buddy_requests (to_user_id);

notify pgrst, 'reload schema';
commit;
