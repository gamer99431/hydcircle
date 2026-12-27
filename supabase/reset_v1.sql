-- ============================================================================
-- WARNING: DESTRUCTIVE WIPE SCRIPT FOR HYDCIRCLE V1 -> V2 MIGRATION
-- Run ONCE in Supabase SQL Editor on project `cakdtvogpmzlddzewuaj`
-- BEFORE running `supabase/schema.sql`.
--
-- Drops all old HydCircle views, tables, functions, and policies in `public`.
-- Does NOT modify `auth` or `storage` schemas directly.
-- ============================================================================

-- 1. Drop Views
drop view if exists public.public_profiles cascade;

-- 2. Drop All v1 & v2 Public Tables (CASCADE removes triggers, indexes & policies)
drop table if exists public.admin_audit_logs cascade;
drop table if exists public.reports cascade;
drop table if exists public.saved_posts cascade;
drop table if exists public.moments cascade;
drop table if exists public.stories cascade;
drop table if exists public.messages cascade;
drop table if exists public.blocks cascade;
drop table if exists public.friendships cascade;
drop table if exists public.meetup_rsvps cascade;
drop table if exists public.poll_votes cascade;
drop table if exists public.post_likes cascade;
drop table if exists public.comments cascade;
drop table if exists public.posts cascade;
drop table if exists public.channels cascade;
drop table if exists public.profiles cascade;

-- 3. Drop All v1 & v2 Helper Functions / RPCs in `public`
drop function if exists public.is_friend(uuid, uuid) cascade;
drop function if exists public.are_friends(uuid, uuid) cascade;
drop function if exists public.is_blocked_between(uuid, uuid) cascade;
drop function if exists public.is_blocked(uuid, uuid) cascade;
drop function if exists public.get_user_role(uuid) cascade;
drop function if exists public.role_rank(text) cascade;
drop function if exists public.is_staff(uuid) cascade;
drop function if exists public.is_profile_moderation_unchanged(uuid, text, boolean, text, timestamptz) cascade;
drop function if exists public.admin_set_user_role(uuid, text) cascade;
drop function if exists public.admin_set_user_role(uuid, text, text) cascade;
drop function if exists public.admin_set_suspension(uuid, boolean, text) cascade;
drop function if exists public.set_updated_at() cascade;

-- Optional: Uncomment ONLY if you also want to purge old uploaded media metadata rows
-- delete from storage.objects where bucket_id = 'hydcircle-media';
