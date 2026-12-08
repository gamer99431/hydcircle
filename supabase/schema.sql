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
  created_at timestamptz default now()
);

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
  created_at timestamptz default now()
);

-- 8. MOMENTS (24h Stories) & SAVED POSTS
create table if not exists moments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete cascade not null,
  caption text default '',
  emoji text default '✨',
  bg_gradient text default 'from-violet-600 to-fuchsia-600',
  image_url text,
  created_at timestamptz default now()
);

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

-- ============================================================
-- PRIVACY-MASKED PUBLIC PROFILES VIEW
-- Masks full_name and dob for every user except the profile owner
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
alter table moments enable row level security;
alter table saved_posts enable row level security;

-- PROFILES POLICIES
drop policy if exists "Profiles are viewable by signed-in users" on profiles;
create policy "Profiles are viewable by signed-in users"
  on profiles for select using (auth.role() = 'authenticated');

drop policy if exists "Users insert own profile" on profiles;
create policy "Users insert own profile"
  on profiles for insert with check (auth.uid() = id);

drop policy if exists "Users update own profile" on profiles;
create policy "Users update own profile"
  on profiles for update using (auth.uid() = id);

-- CHANNELS POLICIES
drop policy if exists "Channels readable by all" on channels;
create policy "Channels readable by all"
  on channels for select using (true);

drop policy if exists "Signed-in users create channels" on channels;
create policy "Signed-in users create channels"
  on channels for insert with check (auth.uid() = created_by);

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

-- POSTS POLICIES (Respects visibility, Friends, and Blocks)
drop policy if exists "View public posts or friends private posts" on posts;
create policy "View public posts or friends private posts"
  on posts for select using (
    not is_blocked_between(auth.uid(), author_id)
    and (
      visibility = 'public'
      or author_id = auth.uid()
      or is_friend(auth.uid(), author_id)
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
  on posts for delete using (auth.uid() = author_id);

-- COMMENTS POLICIES (Private-post comments stay Friends-only + respects Blocks)
drop policy if exists "View comments on visible posts" on comments;
create policy "View comments on visible posts"
  on comments for select using (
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
  on comments for delete using (auth.uid() = author_id);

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
  on reports for select using (auth.uid() = reporter_id);

drop policy if exists "View moments" on moments;
create policy "View moments"
  on moments for select using (
    auth.role() = 'authenticated'
    and not is_blocked_between(auth.uid(), author_id)
  );

drop policy if exists "Create own moments" on moments;
create policy "Create own moments"
  on moments for insert with check (auth.uid() = author_id);

drop policy if exists "Delete own moments" on moments;
create policy "Delete own moments"
  on moments for delete using (auth.uid() = author_id);

drop policy if exists "Manage own saved posts" on saved_posts;
create policy "Manage own saved posts"
  on saved_posts for all using (auth.uid() = user_id);

-- ============================================================
-- SUPABASE STORAGE BUCKET FOR MEDIA (Images, Videos, Audio, Files)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('hydcircle-media', 'hydcircle-media', true, 15728640) -- 15 MB per file
on conflict (id) do nothing;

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
