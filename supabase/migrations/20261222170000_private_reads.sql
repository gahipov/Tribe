-- Step 2a. Adds the private ways to read that the new app version uses.
-- Only adds things, so version 1.0 is not affected. Run before releasing the new version.
begin;

-- Your own full profile
create or replace function public.my_profile() returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid()
$$;

-- Everyone else: only what the People screen shows. Location is rounded to about 1 km.
create or replace function public.people()
returns table (id uuid, full_name text, profile_image text, city text, gym_name text, fitness_interests text[], lat numeric, lng numeric)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.profile_image, p.city, p.gym_name, p.fitness_interests, round(p.lat::numeric, 2), round(p.lng::numeric, 2)
  from public.profiles p where auth.uid() is not null
$$;
revoke execute on function public.my_profile(), public.people() from public, anon;
grant execute on function public.my_profile(), public.people() to authenticated;

-- Buddy requests go to a person, not to an email address. Old and new versions can both send one.
alter table public.buddy_requests add column if not exists to_user_id uuid references auth.users(id) on delete cascade;
update public.buddy_requests r set to_user_id = u.id from auth.users u
  where r.to_user_id is null and lower(u.email) = lower(r.to_user_email);
create or replace function public.fill_buddy_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.to_user_id is not null then
    select u.email into new.to_user_email from auth.users u where u.id = new.to_user_id;
  else
    select u.id into new.to_user_id from auth.users u where lower(u.email) = lower(new.to_user_email) limit 1;
  end if;
  return new;
end $$;
revoke execute on function public.fill_buddy_request() from public, anon, authenticated;
drop trigger if exists fill_buddy_request on public.buddy_requests;
create trigger fill_buddy_request before insert on public.buddy_requests
  for each row execute function public.fill_buddy_request();
create policy "Receiver reads requests" on public.buddy_requests for select to authenticated using ((select auth.uid()) = to_user_id);
create policy "Receiver answers requests" on public.buddy_requests for update to authenticated using ((select auth.uid()) = to_user_id);

notify pgrst, 'reload schema';
commit;
