-- Step 1 of 2. Closes the open access rules without breaking app version 1.0.
-- Changes rules and links between tables only. No row or file is deleted.
begin;

-- 1. Signed-out visitors: nothing in the app reads tables before sign-in
revoke all on all tables in schema public from anon;

-- 2. Pro and email can't be changed from the app; only the server can
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_premium := false;
      new.email := auth.email();
    else
      new.is_premium := old.is_premium;
      new.email := old.email;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before insert or update on public.profiles
  for each row execute function public.guard_profile();

-- 3. XP, records and notifications are written by the server only
drop policy if exists "System manage xp" on public.user_xp;
drop policy if exists "System insert notifications" on public.notifications;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.toggle_like(uuid), public.mark_notifications_read() to authenticated;
alter function public.award_xp(uuid, integer) set search_path = public;
alter function public.check_and_update_pr(uuid, text, numeric, integer) set search_path = public;
alter function public.handle_new_user() set search_path = public;
alter function public.mark_notifications_read() set search_path = public;
alter function public.notify_on_comment() set search_path = public;
alter function public.notify_on_follow() set search_path = public;
alter function public.notify_on_like() set search_path = public;
alter function public.sync_comments_count() set search_path = public;
alter function public.sync_tribe_member_count() set search_path = public;
alter function public.toggle_like(uuid) set search_path = public;

-- 4. Groups: only the creator edits one, only its members read and write its chat
drop policy if exists tribes_update on public.tribes;
create policy tribes_update on public.tribes for update to authenticated
  using ((select auth.uid()) = creator_id) with check ((select auth.uid()) = creator_id);

create or replace function public.in_tribe(p_tribe_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tribe_members m where m.tribe_id = p_tribe_id and m.user_id = auth.uid())
      or exists (select 1 from public.tribes t where t.id = p_tribe_id and t.creator_id = auth.uid())
$$;
revoke execute on function public.in_tribe(uuid) from public, anon;
grant execute on function public.in_tribe(uuid) to authenticated;

drop policy if exists tribe_messages_select on public.tribe_messages;
create policy tribe_messages_select on public.tribe_messages for select to authenticated
  using (public.in_tribe(tribe_id));
drop policy if exists tribe_messages_insert on public.tribe_messages;
create policy tribe_messages_insert on public.tribe_messages for insert to authenticated
  with check ((select auth.uid()) = user_id and public.in_tribe(tribe_id));

-- 5. Files: people can only list, add, replace and delete their own. Public links still open.
drop policy if exists "Anyone can upload media" on storage.objects;
drop policy if exists "Media is publicly accessible" on storage.objects;
drop policy if exists "Users can upload body photos" on storage.objects;
drop policy if exists "Users can upload own body photos" on storage.objects;
drop policy if exists "Users can update body photos" on storage.objects;
drop policy if exists "Body photos are public" on storage.objects;
create policy "Own media" on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own body photos" on storage.objects for all to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = 'weight' and (storage.foldername(name))[2] = (select auth.uid())::text)
  with check (bucket_id = 'body-photos' and (storage.foldername(name))[1] = 'weight' and (storage.foldername(name))[2] = (select auth.uid())::text);
update storage.buckets set allowed_mime_types = array['image/*', 'video/*'] where id = 'media';
update storage.buckets set allowed_mime_types = array['image/*'] where id = 'body-photos';

-- 6. Reports were rejected because this column was missing
alter table public.reports add column if not exists reason text;

-- 7. Deleting an account failed for anyone who had created a group
alter table public.tribes drop constraint tribes_creator_id_fkey,
  add constraint tribes_creator_id_fkey foreign key (creator_id) references auth.users(id) on delete set null;
alter table public.comments drop constraint comments_user_id_fkey,
  add constraint comments_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.workout_plans drop constraint workout_plans_user_id_fkey,
  add constraint workout_plans_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.tribe_messages drop constraint tribe_messages_user_id_fkey,
  add constraint tribe_messages_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.body_measurements drop constraint body_measurements_user_id_fkey,
  add constraint body_measurements_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.posts drop constraint posts_original_post_id_fkey,
  add constraint posts_original_post_id_fkey foreign key (original_post_id) references public.posts(id) on delete set null;
-- Points at profiles so the chat can also show its members' names and photos
alter table public.tribe_members drop constraint tribe_members_user_id_fkey,
  add constraint tribe_members_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;

-- 8. A buddy request's receiver can answer it, not rewrite it
revoke update on public.buddy_requests from authenticated;
grant update (status) on public.buddy_requests to authenticated;

notify pgrst, 'reload schema';
commit;
