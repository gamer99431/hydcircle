-- ============================================================
-- HydCircle — Production Supabase Schema, Storage & Hardened RLS
-- Run this in your Supabase Dashboard -> SQL Editor -> New Query
-- Safe to re-run (idempotent)
-- ============================================================

-- 1. PROFILES (public @username, private real name & DOB, privacy & DM settings)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  username text unique not null,
  dob date,
  gender text default 'Prefer not to say',
  avatar_emoji text default '🦊',
  avatar_url text,
  bio text default '',
  status_today text default '',
  presence text default 'online',          -- 'online', 'away', 'offline'
  account_privacy text default 'public',   -- 'public' or 'private'
  dm_policy text default 'requests',       -- 'requests' or 'everyone'
  interests text[] default '{}',
  socials jsonb default '{}'::jsonb,
  role text not null default 'member' check (role in ('founder', 'co_founder', 'admin', 'member')),
  is_suspended boolean not null default false,
  suspended_reason text default '',
  suspended_at timestamptz,
  phone text,                              -- private (excluded from public_profiles)
  auth_provider text not null default 'email' check (auth_provider in ('email', 'phone', 'google', 'facebook', 'instagram')),
  instagram_id text unique,
  profile_completed boolean not null default false,
  created_at timestamptz default now()
);

alter table profiles add column if not exists role text not null default 'member';
alter table profiles add column if not exists is_suspended boolean not null default false;
alter table profiles add column if not exists suspended_reason text default '';
alter table profiles add column if not exists suspended_at timestamptz;
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists auth_provider text not null default 'email';
alter table profiles add column if not exists instagram_id text;
alter table profiles add column if not exists profile_completed boolean not null default false;
create unique index if not exists profiles_instagram_id_unique_idx
  on profiles (instagram_id)
  where instagram_id is not null;
do $$
begin
  alter table profiles
    add constraint profiles_role_check
    check (role in ('founder', 'co_founder', 'admin', 'member'));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table profiles
    add constraint profiles_auth_provider_check
    check (auth_provider in ('email', 'phone', 'google', 'facebook', 'instagram'));
exception when duplicate_object then null;
end $$;
update profiles
set profile_completed = true
where profile_completed = false
  and length(trim(coalesce(username, ''))) >= 3
  and length(trim(coalesce(full_name, ''))) > 0;

-- 2. CHANNELS
create table if not exists channels (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  interest text not null,
  description text default '',
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 3. FRIENDSHIPS (Friends & Friend Requests)
create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid references profiles(id) on delete cascade not null,
  addressee_id uuid references profiles(id) on delete cascade not null,
  status text default 'pending',           -- 'pending' or 'accepted'
  created_at timestamptz default now(),
  unique (requester_id, addressee_id)
);

-- 4. POSTS (Public & Private Feeds, Pinned, Rich Attachments & Structured Cards)
create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete cascade not null,
  content text default '',
  interest text default 'food',
  visibility text default 'public',        -- 'public' or 'private'
  channel_id uuid references channels(id) on delete set null,
  pinned boolean default false,
  edited boolean default false,
  attachments jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 5. COMMENTS (Text + GIF replies, editable & deletable)
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references posts(id) on delete cascade not null,
  author_id uuid references profiles(id) on delete cascade not null,
  content text default '',
  gif jsonb,
  edited boolean default false,
  created_at timestamptz default now()
);

-- 6. DIRECT MESSAGES & DM REQUESTS
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references profiles(id) on delete cascade not null,
  receiver_id uuid references profiles(id) on delete cascade not null,
  content text default '',
  attachment jsonb,
  is_request boolean default false,
  status text default 'accepted',          -- 'accepted', 'pending', 'declined'
  created_at timestamptz default now()
);

-- 7. SAFETY: BLOCKS & REPORTS
create table if not exists blocks (
  blocker_id uuid references profiles(id) on delete cascade not null,
  blocked_id uuid references profiles(id) on delete cascade not null,
  created_at timestamptz default now(),
  primary key (blocker_id, blocked_id)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id) on delete cascade not null,
  post_id uuid references posts(id) on delete cascade not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz,
  resolution_note text default '',
  created_at timestamptz default now()
);

alter table reports add column if not exists status text not null default 'open';
alter table reports add column if not exists reviewed_by uuid references profiles(id) on delete set null;
alter table reports add column if not exists reviewed_at timestamptz;
alter table reports add column if not exists resolution_note text default '';
do $$
begin
  alter table reports
    add constraint reports_status_check
    check (status in ('open', 'resolved', 'dismissed'));
exception when duplicate_object then null;
end $$;

-- 7B. ADMIN AUDIT LOGS (Immutable trail of moderation & role management actions)
create table if not exists admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id) on delete set null not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text not null,
  details jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

-- 8. MOMENTS / PUBLIC STORIES (24h Photo & 30s Video Stories) & SAVED POSTS
create table if not exists moments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete cascade not null,
  caption text default '',
  emoji text default '✨',
  bg_gradient text default 'from-violet-600 to-fuchsia-600',
  image_url text,
  media_url text,
  media_type text default '',              -- 'image', 'video', or ''
  created_at timestamptz default now()
);

alter table moments add column if not exists media_url text;
alter table moments add column if not exists media_type text default '';

create table if not exists saved_posts (
  user_id uuid references profiles(id) on delete cascade not null,
  post_id uuid references posts(id) on delete cascade not null,
  created_at timestamptz default now(),
  primary key (user_id, post_id)
);

-- ============================================================
-- HELPER FUNCTIONS (SECURITY DEFINER for clean, fast RLS)
-- ============================================================
create or replace function is_friend(uid_a uuid, uid_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from friendships f
    where f.status = 'accepted'
      and ((f.requester_id = uid_a and f.addressee_id = uid_b)
        or (f.addressee_id = uid_a and f.requester_id = uid_b))
  );
$$;

create or replace function is_blocked_between(uid_a uuid, uid_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from blocks b
    where (b.blocker_id = uid_a and b.blocked_id = uid_b)
       or (b.blocker_id = uid_b and b.blocked_id = uid_a)
  );
$$;

create or replace function get_user_role(uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.role from profiles p where p.id = uid), 'member');
$$;

create or replace function role_rank(role_name text)
returns integer
language sql
immutable
as $$
  select case role_name
    when 'founder' then 4
    when 'co_founder' then 3
    when 'admin' then 2
    else 1
  end;
$$;

create or replace function is_staff(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles p
    where p.id = uid
      and p.role in ('founder', 'co_founder', 'admin')
      and not coalesce(p.is_suspended, false)
  );
$$;

create or replace function is_profile_moderation_unchanged(
  uid uuid,
  next_role text,
  next_suspended boolean,
  next_reason text,
  next_suspended_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles p
    where p.id = uid
      and p.role = next_role
      and p.is_suspended = next_suspended
      and coalesce(p.suspended_reason, '') = coalesce(next_reason, '')
      and p.suspended_at is not distinct from next_suspended_at
  );
$$;

-- Guarded Role Management RPC: Founder manages Co-Founder/Admin/Member; Co-Founder manages Admin/Member
create or replace function admin_set_user_role(target_user_id uuid, new_role text)
returns profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  actor_rec profiles%rowtype;
  target_rec profiles%rowtype;
  updated_rec profiles%rowtype;
  founder_total integer;
begin
  if actor_uid is null then
    raise exception 'Authentication required';
  end if;

  if new_role not in ('founder', 'co_founder', 'admin', 'member') then
    raise exception 'Invalid role: %', new_role;
  end if;

  select * into actor_rec from profiles where id = actor_uid;
  if not found or coalesce(actor_rec.is_suspended, false) then
    raise exception 'Active staff account required';
  end if;

  select * into target_rec from profiles where id = target_user_id;
  if not found then
    raise exception 'Target user profile not found';
  end if;

  if actor_rec.role = 'founder' then
    if new_role = 'founder' and target_rec.role <> 'founder' then
      raise exception 'Founder role can only be assigned directly in Supabase SQL Editor';
    end if;
    if target_user_id = actor_uid and new_role <> 'founder' then
      select count(*) into founder_total
      from profiles
      where role = 'founder' and not coalesce(is_suspended, false);
      if founder_total <= 1 then
        raise exception 'Cannot demote the last remaining founder';
      end if;
    end if;
    if target_rec.role = 'founder' and target_user_id <> actor_uid then
      raise exception 'Cannot modify another founder role from the portal';
    end if;
  elsif actor_rec.role = 'co_founder' then
    if target_user_id = actor_uid then
      raise exception 'Co-founders cannot change their own role';
    end if;
    if target_rec.role in ('founder', 'co_founder') then
      raise exception 'Co-founders cannot modify founder or co-founder accounts';
    end if;
    if new_role not in ('admin', 'member') then
      raise exception 'Co-founders can only assign admin or member roles';
    end if;
  else
    raise exception 'Only founders and co-founders can manage admin roles';
  end if;

  update profiles
  set role = new_role
  where id = target_user_id
  returning * into updated_rec;

  insert into admin_audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    actor_uid,
    actor_rec.role,
    'role_changed',
    'profile',
    target_user_id::text,
    jsonb_build_object(
      'target_username', target_rec.username,
      'previous_role', target_rec.role,
      'new_role', new_role
    )
  );

  return updated_rec;
end;
$$;

grant execute on function admin_set_user_role(uuid, text) to authenticated;

-- Guarded User Suspension RPC: Strict rank hierarchy + automatic audit log entry
create or replace function admin_set_suspension(
  target_user_id uuid,
  suspend boolean,
  reason text default ''
)
returns profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  actor_rec profiles%rowtype;
  target_rec profiles%rowtype;
  updated_rec profiles%rowtype;
  clean_reason text := coalesce(trim(reason), '');
begin
  if actor_uid is null then
    raise exception 'Authentication required';
  end if;

  if target_user_id = actor_uid then
    raise exception 'You cannot suspend your own account';
  end if;

  select * into actor_rec from profiles where id = actor_uid;
  if not found or coalesce(actor_rec.is_suspended, false) or actor_rec.role not in ('founder', 'co_founder', 'admin') then
    raise exception 'Active staff account required';
  end if;

  select * into target_rec from profiles where id = target_user_id;
  if not found then
    raise exception 'Target user profile not found';
  end if;

  if role_rank(actor_rec.role) <= role_rank(target_rec.role) then
    raise exception 'Insufficient role rank to moderate this user';
  end if;

  update profiles
  set
    is_suspended = suspend,
    suspended_reason = case when suspend then clean_reason else '' end,
    suspended_at = case when suspend then now() else null end
  where id = target_user_id
  returning * into updated_rec;

  insert into admin_audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    actor_uid,
    actor_rec.role,
    case when suspend then 'user_suspended' else 'user_restored' end,
    'profile',
    target_user_id::text,
    jsonb_build_object(
      'target_username', target_rec.username,
      'target_role', target_rec.role,
      'reason', clean_reason
    )
  );

  return updated_rec;
end;
$$;

grant execute on function admin_set_suspension(uuid, boolean, text) to authenticated;

-- ============================================================
-- PRIVACY-MASKED PUBLIC PROFILES VIEW
-- Masks full_name and dob for every user except the profile owner;
-- keeps phone and instagram_id strictly excluded from public reads.
-- ============================================================
create or replace view public_profiles as
select
  id,
  case when id = auth.uid() then full_name else '' end as full_name,
  username,
  case when id = auth.uid() then dob else null end as dob,
  gender,
  avatar_emoji,
  avatar_url,
  bio,
  status_today,
  presence,
  account_privacy,
  dm_policy,
  interests,
  socials,
  role,
  is_suspended,
  auth_provider,
  profile_completed,
  created_at
from profiles;

grant select on public_profiles to authenticated;

-- ============================================================
-- ENABLE ROW-LEVEL SECURITY
-- ============================================================
alter table profiles enable row level security;
alter table channels enable row level security;
alter table friendships enable row level security;
alter table posts enable row level security;
alter table comments enable row level security;
alter table messages enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table admin_audit_logs enable row level security;
alter table moments enable row level security;
alter table saved_posts enable row level security;

-- PROFILES POLICIES (Prevents self-escalation of role & suspension columns)
drop policy if exists "Profiles are viewable by signed-in users" on profiles;
create policy "Profiles are viewable by signed-in users"
  on profiles for select using (auth.role() = 'authenticated');

drop policy if exists "Users insert own profile" on profiles;
create policy "Users insert own profile"
  on profiles for insert with check (
    auth.uid() = id
    and role = 'member'
    and is_suspended = false
  );

drop policy if exists "Users update own profile" on profiles;
create policy "Users update own profile"
  on profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and is_profile_moderation_unchanged(
      auth.uid(),
      role,
      is_suspended,
      suspended_reason,
      suspended_at
    )
  );

-- CHANNELS POLICIES
drop policy if exists "Channels readable by all" on channels;
create policy "Channels readable by all"
  on channels for select using (true);

drop policy if exists "Signed-in users create channels" on channels;
create policy "Signed-in users create channels"
  on channels for insert with check (auth.uid() = created_by);

drop policy if exists "Staff update channels" on channels;
create policy "Staff update channels"
  on channels for update using (is_staff(auth.uid()));

drop policy if exists "Staff delete channels" on channels;
create policy "Staff delete channels"
  on channels for delete using (is_staff(auth.uid()));

-- FRIENDSHIPS POLICIES
drop policy if exists "View own friendships" on friendships;
create policy "View own friendships"
  on friendships for select using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "Send friend requests" on friendships;
create policy "Send friend requests"
  on friendships for insert with check (
    auth.uid() = requester_id
    and requester_id <> addressee_id
    and not is_blocked_between(requester_id, addressee_id)
  );

drop policy if exists "Accept or update friend requests" on friendships;
create policy "Accept or update friend requests"
  on friendships for update using (auth.uid() = addressee_id or auth.uid() = requester_id);

drop policy if exists "Delete own friendships" on friendships;
create policy "Delete own friendships"
  on friendships for delete using (auth.uid() = addressee_id or auth.uid() = requester_id);

-- POSTS POLICIES (Respects visibility, Friends, Blocks, and Staff Moderation)
drop policy if exists "View public posts or friends private posts" on posts;
create policy "View public posts or friends private posts"
  on posts for select using (
    is_staff(auth.uid())
    or (
      not is_blocked_between(auth.uid(), author_id)
      and (
        visibility = 'public'
        or author_id = auth.uid()
        or is_friend(auth.uid(), author_id)
      )
    )
  );

drop policy if exists "Users create own posts" on posts;
create policy "Users create own posts"
  on posts for insert with check (auth.uid() = author_id);

drop policy if exists "Users edit own posts" on posts;
create policy "Users edit own posts"
  on posts for update using (auth.uid() = author_id);

drop policy if exists "Users delete own posts" on posts;
create policy "Users delete own posts"
  on posts for delete using (auth.uid() = author_id or is_staff(auth.uid()));

-- COMMENTS POLICIES (Private-post comments stay Friends-only + respects Blocks & Staff Moderation)
drop policy if exists "View comments on visible posts" on comments;
create policy "View comments on visible posts"
  on comments for select using (
    is_staff(auth.uid())
    or (
      not is_blocked_between(auth.uid(), author_id)
      and exists (
        select 1 from posts p
        where p.id = comments.post_id
          and not is_blocked_between(auth.uid(), p.author_id)
          and (
            p.visibility = 'public'
            or p.author_id = auth.uid()
            or is_friend(auth.uid(), p.author_id)
          )
      )
    )
  );

drop policy if exists "Users create own comments" on comments;
create policy "Users create own comments"
  on comments for insert with check (
    auth.uid() = author_id
    and exists (
      select 1 from posts p
      where p.id = comments.post_id
        and not is_blocked_between(auth.uid(), p.author_id)
        and (
          p.visibility = 'public'
          or p.author_id = auth.uid()
          or is_friend(auth.uid(), p.author_id)
        )
    )
  );

drop policy if exists "Users edit own comments" on comments;
create policy "Users edit own comments"
  on comments for update using (auth.uid() = author_id);

drop policy if exists "Users delete own comments" on comments;
create policy "Users delete own comments"
  on comments for delete using (auth.uid() = author_id or is_staff(auth.uid()));

-- MESSAGES POLICIES (Enforces Blocks at DB level)
drop policy if exists "View own DMs" on messages;
create policy "View own DMs"
  on messages for select using (
    (auth.uid() = sender_id or auth.uid() = receiver_id)
    and not is_blocked_between(sender_id, receiver_id)
  );

drop policy if exists "Send DMs" on messages;
create policy "Send DMs"
  on messages for insert with check (
    auth.uid() = sender_id
    and sender_id <> receiver_id
    and not is_blocked_between(sender_id, receiver_id)
  );

drop policy if exists "Update own received DM requests" on messages;
create policy "Update own received DM requests"
  on messages for update using (auth.uid() = receiver_id);

-- BLOCKS, REPORTS, MOMENTS, SAVED POSTS
drop policy if exists "Manage own blocks" on blocks;
create policy "Manage own blocks"
  on blocks for all using (auth.uid() = blocker_id);

drop policy if exists "Create reports" on reports;
create policy "Create reports"
  on reports for insert with check (auth.uid() = reporter_id);

drop policy if exists "View own reports" on reports;
create policy "View own reports"
  on reports for select using (auth.uid() = reporter_id or is_staff(auth.uid()));

drop policy if exists "Staff update reports" on reports;
create policy "Staff update reports"
  on reports for update using (is_staff(auth.uid()));

-- ADMIN AUDIT LOGS POLICIES (Staff read & append-only logging)
drop policy if exists "Staff view audit logs" on admin_audit_logs;
create policy "Staff view audit logs"
  on admin_audit_logs for select using (is_staff(auth.uid()));

drop policy if exists "Staff create audit logs" on admin_audit_logs;
create policy "Staff create audit logs"
  on admin_audit_logs for insert with check (
    is_staff(auth.uid())
    and actor_id = auth.uid()
    and actor_role = get_user_role(auth.uid())
  );

drop policy if exists "View moments" on moments;
create policy "View moments"
  on moments for select using (
    is_staff(auth.uid())
    or (
      auth.role() = 'authenticated'
      and not is_blocked_between(auth.uid(), author_id)
    )
  );

drop policy if exists "Create own moments" on moments;
create policy "Create own moments"
  on moments for insert with check (auth.uid() = author_id);

drop policy if exists "Delete own moments" on moments;
create policy "Delete own moments"
  on moments for delete using (auth.uid() = author_id or is_staff(auth.uid()));

drop policy if exists "Manage own saved posts" on saved_posts;
create policy "Manage own saved posts"
  on saved_posts for all using (auth.uid() = user_id);

-- ============================================================
-- SUPABASE STORAGE BUCKET FOR MEDIA (Images, Videos, Audio, Files)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hydcircle-media',
  'hydcircle-media',
  true,
  26214400, -- 25 MB per file (supports 30s HD stories & video posts)
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'audio/webm',
    'audio/mpeg',
    'audio/ogg',
    'audio/mp4',
    'audio/wav',
    'application/pdf',
    'text/plain',
    'application/zip',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read hydcircle media" on storage.objects;
create policy "Public read hydcircle media"
  on storage.objects for select
  using (bucket_id = 'hydcircle-media');

drop policy if exists "Authenticated users upload own hydcircle media" on storage.objects;
create policy "Authenticated users upload own hydcircle media"
  on storage.objects for insert
  with check (
    bucket_id = 'hydcircle-media'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own hydcircle media" on storage.objects;
create policy "Users update own hydcircle media"
  on storage.objects for update
  using (
    bucket_id = 'hydcircle-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'hydcircle-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own hydcircle media" on storage.objects;
create policy "Users delete own hydcircle media"
  on storage.objects for delete
  using (
    bucket_id = 'hydcircle-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- ENABLE SUPABASE REALTIME FOR LIVE FEEDS & DMS
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table posts;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table comments;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table messages;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table friendships;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table moments;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table reports;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table admin_audit_logs;
exception when duplicate_object then null;
end $$;

-- ============================================================
-- SEED DEFAULT HYDERABAD CHANNELS
-- ============================================================
insert into channels (slug, interest, description) values
  ('biryani-hunt', 'food', 'Best dum biryani, haleem, mandi & late-night food trails across Hyderabad'),
  ('hitech-jobs', 'tech', 'Referrals, open roles, interview prep & tech talk in Hyderabad'),
  ('hyd-builders', 'ai', 'AI engineers, indie hackers, weekend shippers & demo nights'),
  ('kbr-sunday-runs', 'meetups', 'Morning runs, cycling clubs & casual weekend meetups'),
  ('chai-and-cafes', 'cafes', 'Irani chai stops, specialty coffee & work-friendly cafes'),
  ('hyd-gamers', 'gaming', 'Valorant, BGMI, FIFA, CS2 squads & LAN nights')
on conflict (slug) do nothing;

-- ============================================================
-- BOOTSTRAP FOUNDER ACCOUNT (Run once in Supabase SQL Editor)
-- Replace 'your_username' with your HydCircle @username to unlock /admin:
-- ============================================================
-- update profiles set role = 'founder' where username = 'your_username';
