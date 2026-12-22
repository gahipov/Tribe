-- Step 2b. Run only once people have moved off app version 1.0, which reads these directly:
-- its People tab, sign-in profile and progress photos stop working after this.
begin;
revoke select on public.profiles from authenticated;
grant select (id, full_name, profile_image, bio, city, gym_name, fitness_interests, created_at) on public.profiles to authenticated;
revoke select on public.buddy_requests from authenticated;
grant select (id, from_user_id, to_user_id, to_user_name, status, message, created_at) on public.buddy_requests to authenticated;
update storage.buckets set public = false where id = 'body-photos';
notify pgrst, 'reload schema';
commit;
