-- ============================================================================
-- HydCircle v2 — Production Supabase Schema, Privacy View, RBAC & Hardened RLS
-- Safe to re-run (100% idempotent — never drops existing v2 data).
-- Zero map-pin or area/location columns.
-- ============================================================================

create extension if not exists pgcrypto;

-- Automatic `updated_at` trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- PROFILES (Private PII stays in `profiles`; public fields exposed via `public_profiles`)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  full_name text not null default '',
  email text,
  dob date,
  gender text not null default 'Prefer not to say',
  phone text,
  instagram_id text,
  auth_provider text not null default 'email'
    check (auth_provider in ('email', 'phone', 'google', 'facebook', 'instagram')),
  avatar_url text,
  avatar_icon text not null default '🦊',
  bio text not null default '',
  interests text[] not null default '{}',
  socials jsonb not null default '{}'::jsonb,
  is_private boolean not null default false,
  dm_policy text not null default 'request'
    check (dm_policy in ('request', 'everyone')),
  presence text not null default 'online'
    check (presence in ('online', 'away', 'offline')),
  status_text text not null default '',
  role text not null default 'member'
    check (role in ('founder', 'co_founder', 'admin', 'member')),
  is_suspended boolean not null default false,
  suspended_reason text not null default '',
  suspended_at timestamptz,
  profile_completed boolean not null default false,
  presence_state text not null default 'offline'
    check (presence_state in ('online', 'away', 'offline')),
  manual_offline boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists presence_state text not null default 'offline'
    check (presence_state in ('online', 'away', 'offline')),
  add column if not exists manual_offline boolean not null default false;

create unique index if not exists profiles_instagram_id_unique_idx
  on public.profiles (instagram_id)
  where instagram_id is not null;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- CHANNELS
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug ~ '^[a-z0-9-]{2,36}$'),
  name text not null,
  description text not null default '',
  topic text not null default 'food',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- POSTS
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public'
    check (visibility in ('public', 'private')),
  post_type text not null default 'text'
    check (post_type in (
      'text', 'image', 'video', 'voice', 'gif',
      'poll', 'meetup', 'referral', 'lfg', 'food', 'file'
    )),
  content text not null default '',
  media_url text,
  media_type text,
  media_items jsonb not null default '[]'::jsonb
    check (jsonb_typeof(media_items) = 'array' and jsonb_array_length(media_items) <= 10),
  payload jsonb not null default '{}'::jsonb,
  hashtags text[] not null default '{}',
  mentions text[] not null default '{}',
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts
  add column if not exists media_items jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.posts'::regclass
      and conname = 'posts_media_items_max_check'
  ) then
    alter table public.posts
      add constraint posts_media_items_max_check
      check (jsonb_typeof(media_items) = 'array' and jsonb_array_length(media_items) <= 10);
  end if;
end $$;

create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_author_id_idx on public.posts (author_id);
create index if not exists posts_hashtags_gin_idx on public.posts using gin (hashtags);

drop trigger if exists trg_posts_updated_at on public.posts;
create trigger trg_posts_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

-- POST LIKES
create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- POLL VOTES
create table if not exists public.poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index >= 0 and option_index <= 10),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- MEETUP RSVPS
create table if not exists public.meetup_rsvps (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'going'
    check (status in ('going', 'interested')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- COMMENTS
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  gif_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comments_post_id_idx on public.comments (post_id, created_at asc);

drop trigger if exists trg_comments_updated_at on public.comments;
create trigger trg_comments_updated_at
  before update on public.comments
  for each row execute function public.set_updated_at();

-- PUBLIC & FOLLOWERS-ONLY STORIES (24h Photo & up to 90s Video Stories — no file size cap)
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public'
    check (visibility in ('public', 'followers')),
  caption text not null default '',
  media_url text not null,
  media_type text not null check (media_type in ('image', 'video')),
  duration_sec integer not null default 15 check (duration_sec > 0 and duration_sec <= 90),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

-- Safe idempotent migration widening stories.duration_sec from <= 30s to <= 90s
do $$
declare
  dur_con record;
begin
  for dur_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.stories'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%duration_sec%'
  loop
    execute format('alter table public.stories drop constraint if exists %I', dur_con.conname);
  end loop;
end $$;

alter table public.stories
  add constraint stories_duration_sec_check
  check (duration_sec > 0 and duration_sec <= 90);

-- Safe idempotent migration for existing databases (migrates legacy 'private' stories -> 'followers')
alter table public.stories
  add column if not exists visibility text not null default 'public';

do $$
declare
  con_rec record;
begin
  for con_rec in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.stories'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%visibility%'
  loop
    execute format('alter table public.stories drop constraint if exists %I', con_rec.conname);
  end loop;
end $$;

update public.stories
set visibility = 'followers'
where visibility = 'private';

alter table public.stories
  add constraint stories_visibility_check
  check (visibility in ('public', 'followers'));

create index if not exists stories_expires_at_idx on public.stories (expires_at desc);
create index if not exists stories_visibility_expires_idx
  on public.stories (visibility, expires_at desc);

-- FRIENDSHIPS (Legacy backup table — preserved untouched during migration to directional `public.follows`)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_unique_pair_idx
  on public.friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

-- DIRECTIONAL FOLLOWS (Instagram-style Followers / Following & Private Account Follow Requests)
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follows_no_self_follow check (follower_id <> following_id),
  constraint follows_unique_pair unique (follower_id, following_id)
);

create index if not exists idx_follows_following_status
  on public.follows (following_id, status, created_at desc);

create index if not exists idx_follows_follower_status
  on public.follows (follower_id, status, created_at desc);

drop trigger if exists trg_follows_updated_at on public.follows;
create trigger trg_follows_updated_at
  before update on public.follows
  for each row execute function public.set_updated_at();

-- Drop `trg_follows_enforce_status` temporarily during idempotent friendship migration
-- so accepted friendships with private accounts stay `accepted` when re-running schema.sql.
drop trigger if exists trg_follows_enforce_status on public.follows;

-- Idempotent Migration: Accepted symmetric friendships -> bidirectional accepted follows
insert into public.follows (follower_id, following_id, status, created_at, updated_at)
select requester_id, addressee_id, 'accepted', created_at, updated_at
from public.friendships
where status = 'accepted' and requester_id <> addressee_id
on conflict (follower_id, following_id) do update
  set status = 'accepted', updated_at = excluded.updated_at;

insert into public.follows (follower_id, following_id, status, created_at, updated_at)
select addressee_id, requester_id, 'accepted', created_at, updated_at
from public.friendships
where status = 'accepted' and requester_id <> addressee_id
on conflict (follower_id, following_id) do update
  set status = 'accepted', updated_at = excluded.updated_at;

-- Idempotent Migration: Pending friend requests -> one-way pending follow requests
insert into public.follows (follower_id, following_id, status, created_at, updated_at)
select requester_id, addressee_id, 'pending', created_at, updated_at
from public.friendships
where status = 'pending' and requester_id <> addressee_id
on conflict (follower_id, following_id) do nothing;

-- BLOCKS
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- DIRECT MESSAGES & DM REQUESTS
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  media_url text,
  media_type text,
  is_request boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists messages_participants_idx
  on public.messages (sender_id, recipient_id, created_at asc);

-- REPORTS
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'story', 'user')),
  target_id text not null,
  reason text not null,
  status text not null default 'open'
    check (status in ('open', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  resolution_note text not null default '',
  created_at timestamptz not null default now()
);

-- ADMIN AUDIT LOGS
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  target_type text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_at_idx
  on public.admin_audit_logs (created_at desc);

-- ============================================================================
-- 2. STRICT PRIVACY VIEW (`public_profiles`)
-- Strictly excludes: full_name, email, dob, phone, instagram_id, suspended_reason
-- ============================================================================
-- City servers. Existing content and accounts belong to Hyderabad. Re-running the
-- seed must never undo a launch (or a pause) made from the staff portal.
create table if not exists public.cities (
  slug text primary key,
  name text not null,
  is_live boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);
insert into public.cities (slug, name, is_live, sort_order) values
  ('hyderabad','Hyderabad',true,1), ('bengaluru','Bengaluru',false,2),
  ('mumbai','Mumbai',false,3), ('delhi-ncr','Delhi NCR',false,4),
  ('pune','Pune',false,5), ('chennai','Chennai',false,6)
on conflict (slug) do nothing;

alter table public.cities enable row level security;
revoke all on public.cities from public, anon, authenticated;
grant select, update (is_live) on public.cities to authenticated;
drop policy if exists cities_read on public.cities;
create policy cities_read on public.cities for select to authenticated using (true);
drop policy if exists cities_launch on public.cities;
create policy cities_launch on public.cities for update to authenticated using (
  exists (select 1 from public.profiles where id = (select auth.uid())
          and role in ('founder','admin') and not is_suspended)
);

alter table public.profiles
  add column if not exists active_city text not null default 'hyderabad' references public.cities(slug),
  add column if not exists joined_cities text[] not null default array['hyderabad']::text[];
alter table public.posts add column if not exists city_slug text not null default 'hyderabad' references public.cities(slug);
alter table public.stories add column if not exists city_slug text not null default 'hyderabad' references public.cities(slug);
alter table public.channels add column if not exists city_slug text not null default 'hyderabad' references public.cities(slug);
create unique index if not exists channels_city_slug_unique on public.channels (city_slug, slug);
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.channels'::regclass
                 and conname = 'channels_city_slug_unique') then
    alter table public.channels add constraint channels_city_slug_unique
      unique using index channels_city_slug_unique;
  end if;
end $$;
alter table public.channels drop constraint if exists channels_slug_key;
create index if not exists posts_city_feed_idx on public.posts (city_slug, visibility, created_at desc);
create index if not exists stories_city_feed_idx on public.stories (city_slug, visibility, created_at desc);

-- Pre-auth signup only needs the names and slugs of available starting cities.
create or replace function public.starting_cities() returns table(slug text, name text)
language sql stable security definer set search_path = '' as $$
  select c.slug, c.name from public.cities c where c.is_live order by c.sort_order, c.slug
$$;
revoke all on function public.starting_cities() from public;
grant execute on function public.starting_cities() to anon, authenticated;

create or replace function public.validate_city_membership() returns trigger
language plpgsql set search_path = '' as $$
declare prior text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    prior := old.joined_cities;
    if new.active_city = old.active_city and new.joined_cities = prior then return new; end if;
  end if;
  if array_position(new.joined_cities, null) is not null
     or not (new.active_city = any(new.joined_cities))
     or exists (select 1 from unnest(new.joined_cities) j where not (j = any(prior))
                and not exists (select 1 from public.cities c where c.slug = j and c.is_live))
     or not exists (select 1 from public.cities c where c.slug = new.active_city and c.is_live) then
    raise exception 'Select a live city server.';
  end if;
  return new;
end $$;
drop trigger if exists validate_city_membership on public.profiles;
create trigger validate_city_membership before insert or update of active_city, joined_cities on public.profiles
for each row execute function public.validate_city_membership();

-- Atomic append avoids losing a membership when two devices join concurrently.
create or replace function public.switch_city(target_city text) returns public.profiles
language plpgsql security invoker set search_path = '' as $$
declare me public.profiles;
begin
  if not exists (select 1 from public.cities where slug = target_city and is_live) then
    raise exception 'That city server is not live.';
  end if;
  update public.profiles set active_city = target_city,
    joined_cities = case when target_city = any(joined_cities) then joined_cities else array_append(joined_cities, target_city) end
    where id = (select auth.uid()) and not is_suspended returning * into strict me;
  return me;
end $$;
revoke all on function public.switch_city(text) from public, anon;
grant execute on function public.switch_city(text) to authenticated;

-- Reject stale composers and direct attempts to publish to an inactive server.
-- Friends copies keep an origin city, but their audience is always global.
create or replace function public.can_publish_in_city(target text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.cities c on c.slug = p.active_city
                 where p.id = (select auth.uid()) and c.slug = target and c.is_live)
$$;
drop policy if exists posts_city_insert on public.posts;
create policy posts_city_insert on public.posts as restrictive for insert to authenticated
with check (visibility = 'private' or public.can_publish_in_city(city_slug));
drop policy if exists stories_city_insert on public.stories;
create policy stories_city_insert on public.stories as restrictive for insert to authenticated
with check (visibility = 'followers' or public.can_publish_in_city(city_slug));
drop policy if exists channels_city_insert on public.channels;
create policy channels_city_insert on public.channels as restrictive for insert to authenticated
with check (public.can_publish_in_city(city_slug));

-- Keep an existing record's server identity stable, including through post edits.
create or replace function public.guard_city_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.city_slug <> old.city_slug then raise exception 'Cannot move content between city servers.'; end if;
  if tg_table_name <> 'channels' then
    if new.visibility = 'public' and old.visibility <> 'public' and not public.can_publish_in_city(new.city_slug) then
      raise exception 'Switch to the origin city before publishing this post or story.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_city_update on public.posts;
create trigger guard_city_update before update of city_slug, visibility on public.posts for each row execute function public.guard_city_update();
drop trigger if exists guard_city_update on public.stories;
create trigger guard_city_update before update of city_slug, visibility on public.stories for each row execute function public.guard_city_update();
drop trigger if exists guard_city_update on public.channels;
create trigger guard_city_update before update of city_slug on public.channels for each row execute function public.guard_city_update();

create or replace view public.public_profiles as
select
  id,
  username,
  avatar_url,
  avatar_icon,
  bio,
  interests,
  socials,
  is_private,
  dm_policy,
  presence,
  status_text,
  role,
  is_suspended,
  profile_completed,
  last_seen_at,
  created_at,
  active_city,
  joined_cities,
  presence_state,
  manual_offline
from public.profiles;

grant select on public.public_profiles to anon, authenticated;

-- ============================================================================
-- 3. SECURITY-DEFINER RBAC & RELATIONSHIP HELPERS
-- ============================================================================
create or replace function public.role_rank(r text)
returns integer
language sql
immutable
as $$
  select case r
    when 'founder' then 4
    when 'co_founder' then 3
    when 'admin' then 2
    else 1
  end;
$$;

create or replace function public.get_user_role(uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.role from public.profiles p where p.id = uid), 'member');
$$;

create or replace function public.is_staff(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid
      and p.role in ('founder', 'co_founder', 'admin')
      and not coalesce(p.is_suspended, false)
  );
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b)
       or (bl.blocker_id = b and bl.blocked_id = a)
  );
$$;

create or replace function public.is_following(viewer_id uuid, target_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    viewer_id is not null
    and target_id is not null
    and exists (
      select 1 from public.follows f
      where f.follower_id = viewer_id
        and f.following_id = target_id
        and f.status = 'accepted'
    ),
    false
  );
$$;

create or replace function public.is_mutual_follow(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_following(u1, u2) and public.is_following(u2, u1);
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_mutual_follow(a, b);
$$;

create or replace function public.has_accepted_dm_thread(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    u1 is not null
    and u2 is not null
    and exists (
      select 1 from public.messages m
      where ((m.sender_id = u1 and m.recipient_id = u2)
          or (m.sender_id = u2 and m.recipient_id = u1))
        and m.is_request = false
    ),
    false
  );
$$;

create or replace function public.can_view_private_content(viewer_id uuid, author_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    viewer_id is not null
    and author_id is not null
    and (
      viewer_id = author_id
      or (
        not public.is_blocked(viewer_id, author_id)
        and public.is_following(viewer_id, author_id)
      )
    ),
    false
  );
$$;

create or replace function public.get_profile_counts(target_uid uuid)
returns table(posts_count bigint, followers_count bigint, following_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    (
      select count(*)
      from public.posts p
      where p.author_id = target_uid
        and (
          p.visibility = 'public'
          or target_uid = auth.uid()
          or public.can_view_private_content(auth.uid(), target_uid)
        )
    ) as posts_count,
    (
      select count(*)
      from public.follows f
      join public.profiles pr on pr.id = f.follower_id
      where f.following_id = target_uid
        and f.status = 'accepted'
        and not pr.is_suspended
    ) as followers_count,
    (
      select count(*)
      from public.follows f
      join public.profiles pr on pr.id = f.following_id
      where f.follower_id = target_uid
        and f.status = 'accepted'
        and not pr.is_suspended
    ) as following_count;
$$;
revoke all on function public.get_profile_counts(uuid) from public;
grant execute on function public.get_profile_counts(uuid) to anon, authenticated;

-- Server-Side Follow & DM Request Enforcement Triggers
create or replace function public.enforce_follow_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_private boolean;
  target_suspended boolean;
begin
  if new.follower_id = new.following_id then
    raise exception 'You cannot follow yourself.';
  end if;

  if public.is_blocked(new.follower_id, new.following_id) then
    raise exception 'Cannot follow this account.';
  end if;

  select p.is_private, p.is_suspended
    into target_private, target_suspended
  from public.profiles p
  where p.id = new.following_id;

  if not found or coalesce(target_suspended, false) then
    raise exception 'Target account is unavailable.';
  end if;

  new.status := case when coalesce(target_private, false) then 'pending' else 'accepted' end;
  return new;
end;
$$;

drop trigger if exists trg_follows_enforce_status on public.follows;
create trigger trg_follows_enforce_status
  before insert on public.follows
  for each row execute function public.enforce_follow_status();

create or replace function public.guard_follow_update()
returns trigger
language plpgsql
as $$
begin
  if new.follower_id <> old.follower_id or new.following_id <> old.following_id then
    raise exception 'Cannot reassign follow participants.';
  end if;
  if old.status = 'accepted' and new.status = 'pending' then
    raise exception 'Cannot revert an accepted follow to pending.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_follows_guard_update on public.follows;
create trigger trg_follows_guard_update
  before update on public.follows
  for each row execute function public.guard_follow_update();

create or replace function public.sync_dm_requests_on_follow_accept()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'accepted' then
    update public.messages
    set is_request = false
    where sender_id = new.following_id
      and recipient_id = new.follower_id
      and is_request = true;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_follows_sync_dm_requests on public.follows;
create trigger trg_follows_sync_dm_requests
  after insert or update of status on public.follows
  for each row execute function public.sync_dm_requests_on_follow_accept();

create or replace function public.auto_accept_pending_follows_on_public()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_private = true and new.is_private = false then
    update public.follows
    set status = 'accepted', updated_at = now()
    where following_id = new.id
      and status = 'pending';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_auto_accept_follows on public.profiles;
create trigger trg_profiles_auto_accept_follows
  after update of is_private on public.profiles
  for each row execute function public.auto_accept_pending_follows_on_public();

create or replace function public.purge_follows_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists trg_blocks_purge_follows on public.blocks;
create trigger trg_blocks_purge_follows
  after insert on public.blocks
  for each row execute function public.purge_follows_on_block();

create or replace function public.enforce_dm_request_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recipient_follows_sender boolean;
  thread_accepted boolean;
  mutual_follow boolean;
  pending_invite_count integer;
begin
  if new.sender_id = new.recipient_id then
    raise exception 'Cannot message yourself.';
  end if;

  if public.is_blocked(new.sender_id, new.recipient_id) then
    raise exception 'Cannot message this account.';
  end if;

  recipient_follows_sender := public.is_following(new.recipient_id, new.sender_id);
  thread_accepted := public.has_accepted_dm_thread(new.sender_id, new.recipient_id);
  mutual_follow := public.is_mutual_follow(new.sender_id, new.recipient_id);

  if not recipient_follows_sender and not thread_accepted then
    new.is_request := true;
    new.read_at := null;

    if new.media_url is not null then
      raise exception 'Attachments unlock once your message request is accepted.';
    end if;

    select count(*)
      into pending_invite_count
    from public.messages m
    where m.sender_id = new.sender_id
      and m.recipient_id = new.recipient_id
      and m.is_request = true;

    if pending_invite_count >= 1 then
      raise exception 'You can send 1 message invite until the recipient accepts.';
    end if;
  else
    new.is_request := false;

    if new.media_url is not null and not (mutual_follow or thread_accepted) then
      raise exception 'Attachments unlock once you follow each other or the chat is accepted.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_messages_enforce_dm_request on public.messages;
create trigger trg_messages_enforce_dm_request
  before insert on public.messages
  for each row execute function public.enforce_dm_request_rules();

create or replace function public.prevent_request_read_leak()
returns trigger
language plpgsql
as $$
begin
  if new.is_request = true then
    new.read_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_messages_prevent_request_read_leak on public.messages;
create trigger trg_messages_prevent_request_read_leak
  before update on public.messages
  for each row execute function public.prevent_request_read_leak();

-- Apply these in addition to the existing block/friend/visibility policies.
-- Staff retain their cross-city moderation queue and owners retain their profile history.
drop policy if exists posts_city_read on public.posts;
create policy posts_city_read on public.posts as restrictive for select to authenticated using (
  visibility = 'private' or author_id = (select auth.uid())
  or (select public.is_staff(auth.uid())) or public.can_publish_in_city(city_slug)
);
drop policy if exists stories_city_read on public.stories;
create policy stories_city_read on public.stories as restrictive for select to authenticated using (
  visibility = 'followers' or author_id = (select auth.uid())
  or (select public.is_staff(auth.uid())) or public.can_publish_in_city(city_slug)
);
drop policy if exists channels_city_read on public.channels;
create policy channels_city_read on public.channels as restrictive for select to authenticated using (
  (select public.is_staff(auth.uid())) or public.can_publish_in_city(city_slug)
);
drop policy if exists posts_no_anonymous_feed on public.posts;
create policy posts_no_anonymous_feed on public.posts as restrictive for select to anon using (false);
drop policy if exists stories_no_anonymous_feed on public.stories;
create policy stories_no_anonymous_feed on public.stories as restrictive for select to anon using (false);
drop policy if exists channels_no_anonymous_feed on public.channels;
create policy channels_no_anonymous_feed on public.channels as restrictive for select to anon using (false);

-- The global @username sheet is author-scoped rather than a second city feed.
-- Respects account-level privacy (`is_private`): unfollowed private profiles do not expose posts.
create or replace function public.profile_public_posts(author uuid) returns setof public.posts
language sql stable security definer set search_path = '' as $$
  select p.* from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where (select auth.uid()) is not null
    and p.author_id = author
    and p.visibility = 'public'
    and not public.is_blocked((select auth.uid()), author)
    and (
      pr.is_private = false
      or public.can_view_private_content((select auth.uid()), author)
      or public.is_staff((select auth.uid()))
    )
  order by p.created_at desc, p.id desc limit 120
$$;
revoke all on function public.profile_public_posts(uuid) from public, anon;
grant execute on function public.profile_public_posts(uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.cities;
exception when duplicate_object then null;
end $$;

create or replace function public.is_not_suspended(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select not p.is_suspended from public.profiles p where p.id = uid), true);
$$;

create or replace function public.is_profile_moderation_unchanged(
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
    select 1 from public.profiles p
    where p.id = uid
      and p.role = next_role
      and p.is_suspended = next_suspended
      and coalesce(p.suspended_reason, '') = coalesce(next_reason, '')
      and p.suspended_at is not distinct from next_suspended_at
  );
$$;

-- Guarded Role Management RPC
create or replace function public.admin_set_user_role(
  target_user_id uuid,
  new_role text,
  note text default ''
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  actor_rec public.profiles%rowtype;
  target_rec public.profiles%rowtype;
  updated_rec public.profiles%rowtype;
  founder_total integer;
begin
  if actor_uid is null then
    raise exception 'Authentication required';
  end if;

  if new_role not in ('founder', 'co_founder', 'admin', 'member') then
    raise exception 'Invalid role: %', new_role;
  end if;

  select * into actor_rec from public.profiles where id = actor_uid;
  if not found or actor_rec.is_suspended then
    raise exception 'Active staff account required';
  end if;

  select * into target_rec from public.profiles where id = target_user_id;
  if not found then
    raise exception 'Target user profile not found';
  end if;

  if actor_rec.role = 'founder' then
    if new_role = 'founder' and target_rec.role <> 'founder' then
      raise exception 'Founder role can only be granted in Supabase SQL Editor';
    end if;
    if target_user_id = actor_uid and new_role <> 'founder' then
      select count(*) into founder_total
      from public.profiles
      where role = 'founder' and not is_suspended;
      if founder_total <= 1 then
        raise exception 'Cannot demote the last remaining founder';
      end if;
    end if;
    if target_rec.role = 'founder' and target_user_id <> actor_uid then
      raise exception 'Cannot modify another founder account from the portal';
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
    raise exception 'Only founders and co-founders can manage staff roles';
  end if;

  update public.profiles
  set role = new_role
  where id = target_user_id
  returning * into updated_rec;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (
    actor_uid,
    'role_changed',
    'user',
    target_user_id::text,
    jsonb_build_object(
      'actor_role', actor_rec.role,
      'target_username', target_rec.username,
      'previous_role', target_rec.role,
      'new_role', new_role,
      'note', coalesce(trim(note), '')
    )
  );

  return updated_rec;
end;
$$;

grant execute on function public.admin_set_user_role(uuid, text, text) to authenticated;

-- Guarded Suspension Management RPC
create or replace function public.admin_set_suspension(
  target_user_id uuid,
  suspend boolean,
  reason text default ''
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  actor_rec public.profiles%rowtype;
  target_rec public.profiles%rowtype;
  updated_rec public.profiles%rowtype;
  clean_reason text := coalesce(trim(reason), '');
begin
  if actor_uid is null then
    raise exception 'Authentication required';
  end if;

  if target_user_id = actor_uid then
    raise exception 'You cannot suspend your own account';
  end if;

  select * into actor_rec from public.profiles where id = actor_uid;
  if not found or actor_rec.is_suspended or actor_rec.role not in ('founder', 'co_founder', 'admin') then
    raise exception 'Active staff account required';
  end if;

  select * into target_rec from public.profiles where id = target_user_id;
  if not found then
    raise exception 'Target user profile not found';
  end if;

  if public.role_rank(actor_rec.role) <= public.role_rank(target_rec.role) then
    raise exception 'Insufficient role rank to moderate this account';
  end if;

  update public.profiles
  set
    is_suspended = suspend,
    suspended_reason = case when suspend then clean_reason else '' end,
    suspended_at = case when suspend then now() else null end
  where id = target_user_id
  returning * into updated_rec;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (
    actor_uid,
    case when suspend then 'user_suspended' else 'user_restored' end,
    'user',
    target_user_id::text,
    jsonb_build_object(
      'actor_role', actor_rec.role,
      'target_username', target_rec.username,
      'target_role', target_rec.role,
      'reason', clean_reason
    )
  );

  return updated_rec;
end;
$$;

grant execute on function public.admin_set_suspension(uuid, boolean, text) to authenticated;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) ON EVERY TABLE
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.poll_votes enable row level security;
alter table public.meetup_rsvps enable row level security;
alter table public.comments enable row level security;
alter table public.stories enable row level security;
alter table public.friendships enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;
alter table public.admin_audit_logs enable row level security;

-- PROFILES POLICIES (Owner reads/writes own; Staff reads all; Self-escalation blocked)
drop policy if exists "profiles_select_owner_or_staff" on public.profiles;
create policy "profiles_select_owner_or_staff"
  on public.profiles for select
  using (auth.uid() = id or public.is_staff(auth.uid()));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (
    auth.uid() = id
    and role = 'member'
    and is_suspended = false
  );

drop policy if exists "profiles_update_own_no_escalation" on public.profiles;
create policy "profiles_update_own_no_escalation"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and public.is_profile_moderation_unchanged(
      auth.uid(),
      role,
      is_suspended,
      suspended_reason,
      suspended_at
    )
  );

-- CHANNELS POLICIES
drop policy if exists "channels_select_all" on public.channels;
create policy "channels_select_all"
  on public.channels for select using (true);

drop policy if exists "channels_insert_authenticated" on public.channels;
create policy "channels_insert_authenticated"
  on public.channels for insert
  with check (
    (auth.uid() = created_by or public.is_staff(auth.uid()))
    and public.is_not_suspended(auth.uid())
  );

drop policy if exists "channels_update_staff" on public.channels;
create policy "channels_update_staff"
  on public.channels for update
  using (public.is_staff(auth.uid()) and public.is_not_suspended(auth.uid()))
  with check (public.is_staff(auth.uid()) and public.is_not_suspended(auth.uid()));

drop policy if exists "channels_delete_staff" on public.channels;
create policy "channels_delete_staff"
  on public.channels for delete using (public.is_staff(auth.uid()));

-- POSTS POLICIES (Public visible unless blocked/private-locked; Following (`private`) visible to accepted followers)
drop policy if exists "posts_select_visible" on public.posts;
create policy "posts_select_visible"
  on public.posts for select
  using (
    public.is_staff((select auth.uid()))
    or (
      visibility = 'public'
      and ((select auth.uid()) is null or not public.is_blocked((select auth.uid()), author_id))
      and (
        exists (select 1 from public.public_profiles pr where pr.id = author_id and pr.is_private = false)
        or public.can_view_private_content((select auth.uid()), author_id)
      )
    )
    or (
      visibility = 'private'
      and public.can_view_private_content((select auth.uid()), author_id)
    )
  );

drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own"
  on public.posts for insert
  with check (
    auth.uid() = author_id
    and public.is_not_suspended(auth.uid())
  );

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own"
  on public.posts for update
  using (
    (auth.uid() = author_id and public.is_not_suspended(auth.uid()))
    or public.is_staff(auth.uid())
  )
  with check (
    (auth.uid() = author_id and public.is_not_suspended(auth.uid()))
    or public.is_staff(auth.uid())
  );

drop policy if exists "posts_delete_own_or_staff" on public.posts;
create policy "posts_delete_own_or_staff"
  on public.posts for delete
  using (auth.uid() = author_id or public.is_staff(auth.uid()));

-- POST LIKES, POLL VOTES & MEETUP RSVPS POLICIES
drop policy if exists "post_likes_select" on public.post_likes;
create policy "post_likes_select"
  on public.post_likes for select using (true);

drop policy if exists "post_likes_manage_own" on public.post_likes;
drop policy if exists "post_likes_insert_own" on public.post_likes;
create policy "post_likes_insert_own"
  on public.post_likes for insert
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "post_likes_update_own" on public.post_likes;
create policy "post_likes_update_own"
  on public.post_likes for update
  using (auth.uid() = user_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "post_likes_delete_own" on public.post_likes;
create policy "post_likes_delete_own"
  on public.post_likes for delete
  using (auth.uid() = user_id);

drop policy if exists "poll_votes_select" on public.poll_votes;
create policy "poll_votes_select"
  on public.poll_votes for select using (true);

drop policy if exists "poll_votes_manage_own" on public.poll_votes;
drop policy if exists "poll_votes_insert_own" on public.poll_votes;
create policy "poll_votes_insert_own"
  on public.poll_votes for insert
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "poll_votes_update_own" on public.poll_votes;
create policy "poll_votes_update_own"
  on public.poll_votes for update
  using (auth.uid() = user_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "poll_votes_delete_own" on public.poll_votes;
create policy "poll_votes_delete_own"
  on public.poll_votes for delete
  using (auth.uid() = user_id);

drop policy if exists "meetup_rsvps_select" on public.meetup_rsvps;
create policy "meetup_rsvps_select"
  on public.meetup_rsvps for select using (true);

drop policy if exists "meetup_rsvps_manage_own" on public.meetup_rsvps;
drop policy if exists "meetup_rsvps_insert_own" on public.meetup_rsvps;
create policy "meetup_rsvps_insert_own"
  on public.meetup_rsvps for insert
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "meetup_rsvps_update_own" on public.meetup_rsvps;
create policy "meetup_rsvps_update_own"
  on public.meetup_rsvps for update
  using (auth.uid() = user_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid()));

drop policy if exists "meetup_rsvps_delete_own" on public.meetup_rsvps;
create policy "meetup_rsvps_delete_own"
  on public.meetup_rsvps for delete
  using (auth.uid() = user_id);

-- COMMENTS POLICIES
-- Keep post RLS (city, privacy and following) in force. The base profiles
-- table is owner/staff only, so read the privacy flag from the public view.
drop policy if exists "comments_select_visible" on public.comments;
create policy "comments_select_visible"
  on public.comments for select
  using (
    public.is_staff(auth.uid())
    or (
      (auth.uid() is null or not public.is_blocked(auth.uid(), author_id))
      and exists (
        select 1 from public.posts p
        join public.public_profiles pr on pr.id = p.author_id
        where p.id = comments.post_id
          and (auth.uid() is null or not public.is_blocked(auth.uid(), p.author_id))
          and (
            (p.visibility = 'public' and (pr.is_private = false or public.can_view_private_content(auth.uid(), p.author_id)))
            or public.can_view_private_content(auth.uid(), p.author_id)
          )
      )
    )
  );

drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own"
  on public.comments for insert
  with check (
    auth.uid() = author_id
    and public.is_not_suspended(auth.uid())
    and exists (
      select 1 from public.posts p
      join public.public_profiles pr on pr.id = p.author_id
      where p.id = comments.post_id
        and not public.is_blocked(auth.uid(), p.author_id)
        and (
          (p.visibility = 'public' and (pr.is_private = false or public.can_view_private_content(auth.uid(), p.author_id)))
          or public.can_view_private_content(auth.uid(), p.author_id)
        )
    )
  );

drop policy if exists "comments_update_own" on public.comments;
create policy "comments_update_own"
  on public.comments for update
  using (auth.uid() = author_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = author_id and public.is_not_suspended(auth.uid()));

drop policy if exists "comments_delete_own_or_staff" on public.comments;
create policy "comments_delete_own_or_staff"
  on public.comments for delete
  using (auth.uid() = author_id or public.is_staff(auth.uid()));

-- Inline comment threads and reactions
alter table public.comments add column if not exists parent_comment_id uuid
  references public.comments(id) on delete cascade;
create index if not exists comments_thread_idx
  on public.comments (post_id, parent_comment_id, created_at);

-- Invoker RLS also prevents replying to a hidden/blocked parent. A comment
-- cannot be moved after insertion, even if the author edits the body.
create or replace function public.check_comment_thread()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.post_id is distinct from old.post_id
       or new.parent_comment_id is distinct from old.parent_comment_id then
      raise exception 'Cannot move a comment between threads';
    end if;
  elsif new.parent_comment_id is not null and not exists (
    select from public.comments c where c.id = new.parent_comment_id
      and c.post_id = new.post_id and c.parent_comment_id is null
  ) then
    raise exception 'Reply must reference a visible root comment on this post';
  end if;
  return new;
end $$;
drop trigger if exists trg_check_comment_thread on public.comments;
create trigger trg_check_comment_thread
  before insert or update of post_id, parent_comment_id on public.comments
  for each row execute function public.check_comment_thread();

create table if not exists public.comment_reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(trim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, emoji)
);
create index if not exists comment_reactions_user_idx on public.comment_reactions(user_id);
alter table public.comment_reactions enable row level security;
revoke all on public.comment_reactions from public, anon, authenticated;
grant select, insert, delete on public.comment_reactions to authenticated;

-- Reuse comments_select_visible (including parent post visibility and blocks).
drop policy if exists reactions_select_visible on public.comment_reactions;
create policy reactions_select_visible on public.comment_reactions for select to authenticated
  using (exists (select from public.comments c where c.id = comment_id)
         and not public.is_blocked(auth.uid(), user_id));
drop policy if exists reactions_insert_own on public.comment_reactions;
create policy reactions_insert_own on public.comment_reactions for insert to authenticated
  with check (auth.uid() = user_id and public.is_not_suspended(auth.uid())
              and exists (select from public.comments c where c.id = comment_id));
drop policy if exists reactions_delete_own on public.comment_reactions;
create policy reactions_delete_own on public.comment_reactions for delete to authenticated
  using (auth.uid() = user_id);

-- STORIES POLICIES (Public visible to authenticated city users; Followers-Only ('followers') visible strictly to author & accepted followers)
drop policy if exists "stories_select_public" on public.stories;
create policy "stories_select_public"
  on public.stories for select
  to authenticated
  using (
    expires_at > now()
    and (
      (
        visibility = 'public'
        and (
          public.is_staff((select auth.uid()))
          or (
            not public.is_blocked((select auth.uid()), author_id)
            and (
              exists (select 1 from public.public_profiles pr where pr.id = author_id and pr.is_private = false)
              or public.can_view_private_content((select auth.uid()), author_id)
            )
          )
        )
      )
      or (
        visibility = 'followers'
        and public.can_view_private_content((select auth.uid()), author_id)
      )
    )
  );

drop policy if exists "stories_insert_own" on public.stories;
create policy "stories_insert_own"
  on public.stories for insert
  with check (
    auth.uid() = author_id
    and public.is_not_suspended(auth.uid())
  );

drop policy if exists "stories_update_own" on public.stories;
create policy "stories_update_own"
  on public.stories for update
  using (auth.uid() = author_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = author_id and public.is_not_suspended(auth.uid()));

drop policy if exists "stories_delete_own_or_staff" on public.stories;
create policy "stories_delete_own_or_staff"
  on public.stories for delete
  using (auth.uid() = author_id or public.is_staff(auth.uid()));

-- FRIENDSHIPS POLICIES
drop policy if exists "friendships_select_own" on public.friendships;
create policy "friendships_select_own"
  on public.friendships for select
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own"
  on public.friendships for insert
  with check (
    auth.uid() = requester_id
    and requester_id <> addressee_id
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(auth.uid(), addressee_id)
  );

drop policy if exists "friendships_update_participants" on public.friendships;
create policy "friendships_update_participants"
  on public.friendships for update
  using (
    (auth.uid() = requester_id or auth.uid() = addressee_id)
    and public.is_not_suspended(auth.uid())
  )
  with check (
    (auth.uid() = requester_id or auth.uid() = addressee_id)
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(requester_id, addressee_id)
  );

drop policy if exists "friendships_delete_participants" on public.friendships;
create policy "friendships_delete_participants"
  on public.friendships for delete
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- FOLLOWS POLICIES (Instagram-style directional follows & private request approvals)
drop policy if exists "follows_select_visible" on public.follows;
create policy "follows_select_visible"
  on public.follows for select
  using (
    (select auth.uid()) = follower_id
    or (select auth.uid()) = following_id
    or public.is_staff((select auth.uid()))
    or (
      status = 'accepted'
      and (select auth.uid()) is not null
      and not public.is_blocked((select auth.uid()), follower_id)
      and not public.is_blocked((select auth.uid()), following_id)
      and (
        exists (select 1 from public.public_profiles p where p.id = following_id and p.is_private = false)
        or public.is_following((select auth.uid()), following_id)
        or exists (select 1 from public.public_profiles p where p.id = follower_id and p.is_private = false)
        or public.is_following((select auth.uid()), follower_id)
      )
    )
  );

drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own"
  on public.follows for insert
  with check (
    auth.uid() = follower_id
    and follower_id <> following_id
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(follower_id, following_id)
  );

drop policy if exists "follows_update_target_confirm" on public.follows;
create policy "follows_update_target_confirm"
  on public.follows for update
  using (
    auth.uid() = following_id
    and status = 'pending'
    and public.is_not_suspended(auth.uid())
  )
  with check (
    auth.uid() = following_id
    and status = 'accepted'
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(follower_id, following_id)
  );

drop policy if exists "follows_delete_participants" on public.follows;
create policy "follows_delete_participants"
  on public.follows for delete
  using (auth.uid() = follower_id or auth.uid() = following_id);

-- BLOCKS POLICIES
drop policy if exists "blocks_manage_own" on public.blocks;
create policy "blocks_manage_own"
  on public.blocks for all
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id and blocker_id <> blocked_id);

-- MESSAGES POLICIES (Strictly between sender & recipient, respecting blocks)
drop policy if exists "messages_select_participants" on public.messages;
create policy "messages_select_participants"
  on public.messages for select
  using (
    (auth.uid() = sender_id or auth.uid() = recipient_id)
    and not public.is_blocked(sender_id, recipient_id)
  );

drop policy if exists "messages_insert_sender" on public.messages;
create policy "messages_insert_sender"
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and sender_id <> recipient_id
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(auth.uid(), recipient_id)
  );

drop policy if exists "messages_update_recipient" on public.messages;
create policy "messages_update_recipient"
  on public.messages for update
  using (auth.uid() = recipient_id and public.is_not_suspended(auth.uid()))
  with check (auth.uid() = recipient_id and public.is_not_suspended(auth.uid()));

drop policy if exists "messages_delete_participants" on public.messages;
create policy "messages_delete_participants"
  on public.messages for delete
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

-- REPORTS POLICIES
drop policy if exists "reports_insert_authenticated" on public.reports;
create policy "reports_insert_authenticated"
  on public.reports for insert
  with check (auth.uid() = reporter_id and public.is_not_suspended(auth.uid()));

drop policy if exists "reports_select_own_or_staff" on public.reports;
create policy "reports_select_own_or_staff"
  on public.reports for select
  using (auth.uid() = reporter_id or public.is_staff(auth.uid()));

drop policy if exists "reports_update_staff" on public.reports;
create policy "reports_update_staff"
  on public.reports for update
  using (public.is_staff(auth.uid()) and public.is_not_suspended(auth.uid()))
  with check (public.is_staff(auth.uid()) and public.is_not_suspended(auth.uid()));

-- ADMIN AUDIT LOGS POLICIES (Staff only)
drop policy if exists "audit_logs_select_staff" on public.admin_audit_logs;
create policy "audit_logs_select_staff"
  on public.admin_audit_logs for select
  using (public.is_staff(auth.uid()));

drop policy if exists "audit_logs_insert_staff" on public.admin_audit_logs;
create policy "audit_logs_insert_staff"
  on public.admin_audit_logs for insert
  with check (public.is_staff(auth.uid()) and actor_id = auth.uid());

-- ============================================================================
-- 5. SUPABASE STORAGE BUCKET (`hydcircle-media`)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hydcircle-media',
  'hydcircle-media',
  true,
  null, -- No file size cap on uploads; videos bounded strictly by duration (<= 90s)
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/heic',
    'image/heif',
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
    and public.is_not_suspended(auth.uid())
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own hydcircle media" on storage.objects;
create policy "Users update own hydcircle media"
  on storage.objects for update
  using (
    bucket_id = 'hydcircle-media'
    and public.is_not_suspended(auth.uid())
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'hydcircle-media'
    and public.is_not_suspended(auth.uid())
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own hydcircle media" on storage.objects;
create policy "Users delete own hydcircle media"
  on storage.objects for delete
  using (
    bucket_id = 'hydcircle-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 5B. CIRCLES, MEMBERSHIPS, JOIN APPLICATIONS, DISCUSSIONS & NOTIFICATIONS
-- ============================================================================

create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  city_slug text not null default 'hyderabad' references public.cities(slug),
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  category text not null check (
    category in (
      'Bike Rides',
      'Events',
      'Parties',
      'Companies & Jobs',
      'Sports',
      'Food & Chai'
    )
  ),
  description text not null default '' check (char_length(description) <= 400),
  visibility text not null default 'private'
    check (visibility in ('public', 'private')),
  join_question text not null default 'Why do you want to join this circle?'
    check (char_length(trim(join_question)) between 3 and 240),
  member_count integer not null default 0 check (member_count >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city_slug, slug)
);

create index if not exists circles_city_created_idx
  on public.circles (city_slug, created_at desc);
create index if not exists circles_city_category_idx
  on public.circles (city_slug, category);

drop trigger if exists trg_circles_updated_at on public.circles;
create trigger trg_circles_updated_at
  before update on public.circles
  for each row execute function public.set_updated_at();

create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create index if not exists circle_members_user_idx
  on public.circle_members (user_id, joined_at desc);

create table if not exists public.circle_join_requests (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer text not null check (char_length(trim(answer)) > 0),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (circle_id, user_id)
);

create index if not exists circle_join_requests_circle_status_idx
  on public.circle_join_requests (circle_id, status, created_at desc);
create index if not exists circle_join_requests_user_status_idx
  on public.circle_join_requests (user_id, status);

create table if not exists public.circle_discussions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  parent_id uuid references public.circle_discussions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text,
  gif_url text,
  created_at timestamptz not null default now(),
  check (
    coalesce(char_length(trim(content)), 0) > 0
    or coalesce(char_length(trim(gif_url)), 0) > 0
  )
);

create index if not exists circle_discussions_circle_created_idx
  on public.circle_discussions (circle_id, created_at asc);
create index if not exists circle_discussions_parent_idx
  on public.circle_discussions (parent_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null check (
    kind in (
      'circle_join_request',
      'circle_join_approved',
      'circle_join_declined',
      'post_like',
      'post_comment',
      'comment_reply',
      'comment_like',
      'follow_request',
      'follow_accepted',
      'story_like',
      'story_reply'
    )
  ),
  circle_id uuid references public.circles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  story_id uuid references public.stories(id) on delete cascade,
  message text not null check (char_length(trim(message)) between 1 and 300),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications
  add column if not exists post_id uuid references public.posts(id) on delete cascade,
  add column if not exists comment_id uuid references public.comments(id) on delete cascade,
  add column if not exists story_id uuid references public.stories(id) on delete cascade;

do $$
declare
  con_rec record;
begin
  for con_rec in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.notifications'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%kind%'
  loop
    execute format('alter table public.notifications drop constraint if exists %I', con_rec.conname);
  end loop;
end $$;

alter table public.notifications
  add constraint notifications_kind_check
  check (
    kind in (
      'circle_join_request',
      'circle_join_approved',
      'circle_join_declined',
      'post_like',
      'post_comment',
      'comment_reply',
      'comment_like',
      'follow_request',
      'follow_accepted',
      'story_like',
      'story_reply'
    )
  );

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

-- STORY LIKES
create table if not exists public.story_likes (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create index if not exists story_likes_story_idx
  on public.story_likes (story_id, created_at desc);

alter table public.story_likes enable row level security;

drop policy if exists "story_likes_select_visible" on public.story_likes;
create policy "story_likes_select_visible"
  on public.story_likes for select
  to authenticated
  using (
    not public.is_blocked(auth.uid(), user_id)
    and exists (select 1 from public.stories s where s.id = story_id)
  );

drop policy if exists "story_likes_insert_own" on public.story_likes;
create policy "story_likes_insert_own"
  on public.story_likes for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_not_suspended(auth.uid())
    and exists (select 1 from public.stories s where s.id = story_id)
  );

drop policy if exists "story_likes_delete_own" on public.story_likes;
create policy "story_likes_delete_own"
  on public.story_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- Circle Membership Helper Functions (SECURITY DEFINER to avoid RLS recursion)
create or replace function public.is_circle_member(
  target_circle_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_user_id is not null
     and exists (
       select 1
       from public.circle_members cm
       where cm.circle_id = target_circle_id
         and cm.user_id = target_user_id
     );
$$;

create or replace function public.is_circle_admin(
  target_circle_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_user_id is not null
     and exists (
       select 1
       from public.circle_members cm
       where cm.circle_id = target_circle_id
         and cm.user_id = target_user_id
         and cm.role = 'admin'
     );
$$;

-- Sync member_count on public.circles whenever memberships change
create or replace function public.sync_circle_member_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_cid uuid := coalesce(new.circle_id, old.circle_id);
begin
  update public.circles c
  set member_count = (
    select count(*)::integer
    from public.circle_members cm
    where cm.circle_id = target_cid
  )
  where c.id = target_cid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_circle_members_sync_count on public.circle_members;
create trigger trg_circle_members_sync_count
  after insert or delete on public.circle_members
  for each row execute function public.sync_circle_member_count();

-- Auto-enroll circle creator as 'admin' on circle creation
create or replace function public.add_circle_creator_as_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.created_by is not null then
    insert into public.circle_members (circle_id, user_id, role)
    values (new.id, new.created_by, 'admin')
    on conflict (circle_id, user_id) do update set role = 'admin';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_circles_add_creator_admin on public.circles;
create trigger trg_circles_add_creator_admin
  after insert on public.circles
  for each row execute function public.add_circle_creator_as_admin();

-- Validate circle discussion parent belongs to same circle
create or replace function public.guard_circle_discussion_parent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  parent_circle uuid;
begin
  if new.parent_id is not null then
    select cd.circle_id
      into parent_circle
    from public.circle_discussions cd
    where cd.id = new.parent_id;

    if parent_circle is null or parent_circle <> new.circle_id then
      raise exception 'Reply parent must belong to the same circle.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_circle_discussions_guard_parent on public.circle_discussions;
create trigger trg_circle_discussions_guard_parent
  before insert or update of circle_id, parent_id on public.circle_discussions
  for each row execute function public.guard_circle_discussion_parent();

-- Notify Circle Admins when a pending join application is submitted
create or replace function public.notify_admins_on_circle_join_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  applicant_handle text;
  circle_title text;
  admin_rec record;
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    select p.username
      into applicant_handle
    from public.profiles p
    where p.id = new.user_id;

    select c.name
      into circle_title
    from public.circles c
    where c.id = new.circle_id;

    for admin_rec in
      select cm.user_id
      from public.circle_members cm
      where cm.circle_id = new.circle_id
        and cm.role = 'admin'
        and cm.user_id <> new.user_id
    loop
      insert into public.notifications (
        recipient_id,
        actor_id,
        kind,
        circle_id,
        message
      )
      values (
        admin_rec.user_id,
        new.user_id,
        'circle_join_request',
        new.circle_id,
        format(
          '@%s requested to join %s',
          coalesce(applicant_handle, 'member'),
          coalesce(circle_title, 'your circle')
        )
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_circle_join_request_notify on public.circle_join_requests;
create trigger trg_circle_join_request_notify
  after insert or update of status on public.circle_join_requests
  for each row execute function public.notify_admins_on_circle_join_request();

-- Auto-approve pending join requests when Circle visibility switches Private -> Public
create or replace function public.auto_approve_circle_requests_on_public()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  req_rec record;
begin
  if old.visibility = 'private' and new.visibility = 'public' then
    for req_rec in
      select r.id, r.user_id
      from public.circle_join_requests r
      where r.circle_id = new.id
        and r.status = 'pending'
    loop
      insert into public.circle_members (circle_id, user_id, role)
      values (new.id, req_rec.user_id, 'member')
      on conflict (circle_id, user_id) do nothing;

      update public.circle_join_requests
      set status = 'approved',
          reviewed_at = now()
      where id = req_rec.id;

      insert into public.notifications (
        recipient_id,
        actor_id,
        kind,
        circle_id,
        message
      )
      values (
        req_rec.user_id,
        auth.uid(),
        'circle_join_approved',
        new.id,
        format('Your request to join %s was approved', new.name)
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_circles_auto_approve_on_public on public.circles;
create trigger trg_circles_auto_approve_on_public
  after update of visibility on public.circles
  for each row execute function public.auto_approve_circle_requests_on_public();

-- Atomic Approve Join Request RPC
create or replace function public.approve_circle_join_request(
  target_request_id uuid
)
returns public.circle_join_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  req_rec public.circle_join_requests%rowtype;
  updated_req public.circle_join_requests%rowtype;
  circle_title text;
begin
  if actor_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not public.is_not_suspended(actor_uid) then
    raise exception 'Suspended accounts cannot manage circles.';
  end if;

  select *
    into req_rec
  from public.circle_join_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Join request not found.';
  end if;

  if not public.is_circle_admin(req_rec.circle_id, actor_uid) then
    raise exception 'Only circle admins can approve join requests.';
  end if;

  update public.circle_join_requests
  set status = 'approved',
      reviewed_at = now()
  where id = target_request_id
  returning * into updated_req;

  insert into public.circle_members (circle_id, user_id, role)
  values (req_rec.circle_id, req_rec.user_id, 'member')
  on conflict (circle_id, user_id) do nothing;

  select c.name
    into circle_title
  from public.circles c
  where c.id = req_rec.circle_id;

  insert into public.notifications (
    recipient_id,
    actor_id,
    kind,
    circle_id,
    message
  )
  values (
    req_rec.user_id,
    actor_uid,
    'circle_join_approved',
    req_rec.circle_id,
    format(
      'Your request to join %s was approved',
      coalesce(circle_title, 'the circle')
    )
  );

  return updated_req;
end;
$$;

grant execute on function public.approve_circle_join_request(uuid) to authenticated;

-- Atomic Decline Join Request RPC
create or replace function public.decline_circle_join_request(
  target_request_id uuid
)
returns public.circle_join_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_uid uuid := auth.uid();
  req_rec public.circle_join_requests%rowtype;
  updated_req public.circle_join_requests%rowtype;
begin
  if actor_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not public.is_not_suspended(actor_uid) then
    raise exception 'Suspended accounts cannot manage circles.';
  end if;

  select *
    into req_rec
  from public.circle_join_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Join request not found.';
  end if;

  if not public.is_circle_admin(req_rec.circle_id, actor_uid) then
    raise exception 'Only circle admins can decline join requests.';
  end if;

  update public.circle_join_requests
  set status = 'declined',
      reviewed_at = now()
  where id = target_request_id
  returning * into updated_req;

  return updated_req;
end;
$$;

grant execute on function public.decline_circle_join_request(uuid) to authenticated;

-- Enable RLS across Circles & Notifications tables
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_join_requests enable row level security;
alter table public.circle_discussions enable row level security;
alter table public.notifications enable row level security;

-- CIRCLES RLS
drop policy if exists "circles_select_authenticated" on public.circles;
create policy "circles_select_authenticated"
  on public.circles for select
  to authenticated
  using (
    coalesce(is_mature, false) = false
    or (select auth.uid()) = created_by
    or public.is_circle_admin(id, (select auth.uid()))
    or public.is_staff((select auth.uid()))
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and coalesce(p.show_mature_content, false) = true
    )
  );

drop policy if exists "circles_insert_authenticated" on public.circles;
create policy "circles_insert_authenticated"
  on public.circles for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and public.is_not_suspended(auth.uid())
    and public.can_publish_in_city(city_slug)
  );

drop policy if exists "circles_update_admin" on public.circles;
create policy "circles_update_admin"
  on public.circles for update
  to authenticated
  using (
    public.is_circle_admin(id, auth.uid())
    and public.is_not_suspended(auth.uid())
  )
  with check (
    public.is_circle_admin(id, auth.uid())
    and public.is_not_suspended(auth.uid())
  );

drop policy if exists "circles_delete_admin" on public.circles;
create policy "circles_delete_admin"
  on public.circles for delete
  to authenticated
  using (
    (public.is_circle_admin(id, auth.uid()) or public.is_staff(auth.uid()))
    and public.is_not_suspended(auth.uid())
  );

-- CIRCLE MEMBERS RLS
drop policy if exists "circle_members_select_visible" on public.circle_members;
create policy "circle_members_select_visible"
  on public.circle_members for select
  to authenticated
  using (
    exists (
      select 1
      from public.circles c
      where c.id = circle_id
        and c.visibility = 'public'
        and (
          coalesce(c.is_mature, false) = false
          or public.is_staff((select auth.uid()))
          or exists (
            select 1
            from public.profiles p
            where p.id = (select auth.uid())
              and coalesce(p.show_mature_content, false) = true
          )
        )
    )
    or public.is_circle_member(circle_id, (select auth.uid()))
  );

drop policy if exists "circle_members_insert_allowed" on public.circle_members;
create policy "circle_members_insert_allowed"
  on public.circle_members for insert
  to authenticated
  with check (
    public.is_not_suspended(auth.uid())
    and (
      (
        auth.uid() = user_id
        and role = 'member'
        and exists (
          select 1
          from public.circles c
          where c.id = circle_id
            and c.visibility = 'public'
        )
      )
      or (
        auth.uid() = user_id
        and role = 'admin'
        and exists (
          select 1
          from public.circles c
          where c.id = circle_id
            and c.created_by = auth.uid()
        )
      )
      or public.is_circle_admin(circle_id, auth.uid())
    )
  );

drop policy if exists "circle_members_delete_self_or_admin" on public.circle_members;
create policy "circle_members_delete_self_or_admin"
  on public.circle_members for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

-- CIRCLE JOIN REQUESTS RLS
drop policy if exists "circle_join_requests_select_own_or_admin" on public.circle_join_requests;
create policy "circle_join_requests_select_own_or_admin"
  on public.circle_join_requests for select
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

drop policy if exists "circle_join_requests_insert_applicant" on public.circle_join_requests;
create policy "circle_join_requests_insert_applicant"
  on public.circle_join_requests for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and char_length(trim(answer)) > 0
    and public.is_not_suspended(auth.uid())
    and not public.is_circle_member(circle_id, auth.uid())
  );

drop policy if exists "circle_join_requests_update_applicant_or_admin" on public.circle_join_requests;
create policy "circle_join_requests_update_applicant_or_admin"
  on public.circle_join_requests for update
  to authenticated
  using (
    public.is_not_suspended(auth.uid())
    and (
      auth.uid() = user_id
      or public.is_circle_admin(circle_id, auth.uid())
    )
  )
  with check (
    public.is_not_suspended(auth.uid())
    and (
      (
        auth.uid() = user_id
        and status = 'pending'
        and char_length(trim(answer)) > 0
        and not public.is_circle_member(circle_id, auth.uid())
      )
      or public.is_circle_admin(circle_id, auth.uid())
    )
  );

drop policy if exists "circle_join_requests_delete_applicant_or_admin" on public.circle_join_requests;
create policy "circle_join_requests_delete_applicant_or_admin"
  on public.circle_join_requests for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

-- CIRCLE DISCUSSIONS RLS
drop policy if exists "circle_discussions_select_allowed" on public.circle_discussions;
create policy "circle_discussions_select_allowed"
  on public.circle_discussions for select
  to authenticated
  using (
    not public.is_blocked((select auth.uid()), user_id)
    and (
      exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.visibility = 'public'
          and (
            coalesce(c.is_mature, false) = false
            or public.is_staff((select auth.uid()))
            or exists (
              select 1
              from public.profiles p
              where p.id = (select auth.uid())
                and coalesce(p.show_mature_content, false) = true
            )
          )
      )
      or public.is_circle_member(circle_id, (select auth.uid()))
    )
  );

drop policy if exists "circle_discussions_insert_member" on public.circle_discussions;
create policy "circle_discussions_insert_member"
  on public.circle_discussions for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_not_suspended(auth.uid())
    and public.is_circle_member(circle_id, auth.uid())
  );

drop policy if exists "circle_discussions_delete_author_or_admin" on public.circle_discussions;
create policy "circle_discussions_delete_author_or_admin"
  on public.circle_discussions for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
    or public.is_staff(auth.uid())
  );

-- NOTIFICATIONS RLS & AUTOMATIC SOCIAL ACTIVITY TRIGGERS
drop policy if exists "notifications_select_recipient" on public.notifications;
create policy "notifications_select_recipient"
  on public.notifications for select
  to authenticated
  using (auth.uid() = recipient_id);

drop policy if exists "notifications_insert_actor" on public.notifications;
create policy "notifications_insert_actor"
  on public.notifications for insert
  to authenticated
  with check (
    auth.uid() = actor_id
    and recipient_id <> auth.uid()
    and public.is_not_suspended(auth.uid())
    and not public.is_blocked(auth.uid(), recipient_id)
  );

drop policy if exists "notifications_update_recipient" on public.notifications;
create policy "notifications_update_recipient"
  on public.notifications for update
  to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

drop policy if exists "notifications_delete_recipient" on public.notifications;
create policy "notifications_delete_recipient"
  on public.notifications for delete
  to authenticated
  using (auth.uid() = recipient_id);

create or replace function public.notify_on_post_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_owner uuid;
  actor_handle text;
begin
  select p.author_id into post_owner from public.posts p where p.id = new.post_id;
  if post_owner is null or post_owner = new.user_id or public.is_blocked(post_owner, new.user_id) then
    return new;
  end if;

  select pr.username into actor_handle from public.profiles pr where pr.id = new.user_id;
  insert into public.notifications (recipient_id, actor_id, kind, post_id, message)
  values (
    post_owner,
    new.user_id,
    'post_like',
    new.post_id,
    format('@%s liked your post', coalesce(actor_handle, 'member'))
  );
  return new;
end;
$$;

drop trigger if exists trg_post_likes_notify on public.post_likes;
create trigger trg_post_likes_notify
  after insert on public.post_likes
  for each row execute function public.notify_on_post_like();

create or replace function public.notify_on_comment_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_owner uuid;
  parent_owner uuid;
  actor_handle text;
  snippet text;
begin
  select pr.username into actor_handle from public.profiles pr where pr.id = new.author_id;
  snippet := left(coalesce(nullif(trim(new.content), ''), 'sent a GIF'), 120);

  if new.parent_comment_id is not null then
    select c.author_id into parent_owner from public.comments c where c.id = new.parent_comment_id;
    if parent_owner is not null and parent_owner <> new.author_id and not public.is_blocked(parent_owner, new.author_id) then
      insert into public.notifications (recipient_id, actor_id, kind, post_id, comment_id, message)
      values (
        parent_owner,
        new.author_id,
        'comment_reply',
        new.post_id,
        new.id,
        left(format('@%s replied: %s', coalesce(actor_handle, 'member'), snippet), 280)
      );
    end if;
  end if;

  select p.author_id into post_owner from public.posts p where p.id = new.post_id;
  if post_owner is not null
     and post_owner <> new.author_id
     and (parent_owner is null or post_owner <> parent_owner)
     and not public.is_blocked(post_owner, new.author_id) then
    insert into public.notifications (recipient_id, actor_id, kind, post_id, comment_id, message)
    values (
      post_owner,
      new.author_id,
      'post_comment',
      new.post_id,
      new.id,
      left(format('@%s commented: %s', coalesce(actor_handle, 'member'), snippet), 280)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_comments_notify on public.comments;
create trigger trg_comments_notify
  after insert on public.comments
  for each row execute function public.notify_on_comment_created();

create or replace function public.notify_on_comment_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  comment_owner uuid;
  target_post uuid;
  actor_handle text;
begin
  if new.emoji <> '❤️' then
    return new;
  end if;
  select c.author_id, c.post_id into comment_owner, target_post
  from public.comments c
  where c.id = new.comment_id;

  if comment_owner is null or comment_owner = new.user_id or public.is_blocked(comment_owner, new.user_id) then
    return new;
  end if;

  select pr.username into actor_handle from public.profiles pr where pr.id = new.user_id;
  insert into public.notifications (recipient_id, actor_id, kind, post_id, comment_id, message)
  values (
    comment_owner,
    new.user_id,
    'comment_like',
    target_post,
    new.comment_id,
    format('@%s liked your comment', coalesce(actor_handle, 'member'))
  );
  return new;
end;
$$;

drop trigger if exists trg_comment_reactions_notify on public.comment_reactions;
create trigger trg_comment_reactions_notify
  after insert on public.comment_reactions
  for each row execute function public.notify_on_comment_reaction();

create or replace function public.notify_on_story_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  story_owner uuid;
  actor_handle text;
begin
  select s.author_id into story_owner from public.stories s where s.id = new.story_id;
  if story_owner is null or story_owner = new.user_id or public.is_blocked(story_owner, new.user_id) then
    return new;
  end if;

  select pr.username into actor_handle from public.profiles pr where pr.id = new.user_id;
  insert into public.notifications (recipient_id, actor_id, kind, story_id, message)
  values (
    story_owner,
    new.user_id,
    'story_like',
    new.story_id,
    format('@%s liked your story', coalesce(actor_handle, 'member'))
  );
  return new;
end;
$$;

drop trigger if exists trg_story_likes_notify on public.story_likes;
create trigger trg_story_likes_notify
  after insert on public.story_likes
  for each row execute function public.notify_on_story_like();

-- ============================================================================
-- 6. SUPABASE REALTIME PUBLICATION
-- ============================================================================
-- Full replica identity gives UPDATE/DELETE Realtime payloads all columns so
-- sender_id/recipient_id filters and read receipts work reliably.
alter table public.messages replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'posts',
    'comments',
    'comment_reactions',
    'stories',
    'messages',
    'friendships',
    'follows',
    'profiles',
    'reports',
    'admin_audit_logs',
    'circles',
    'circle_members',
    'circle_join_requests',
    'circle_discussions',
    'notifications',
    'story_likes'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

-- ============================================================================
-- 7. SEED DEFAULT HYDERABAD CHANNELS & STARTER CIRCLES
-- ============================================================================
insert into public.channels (slug, name, topic, description) values
  ('biryani-hunt', 'Biryani Hunt', 'food', 'Best dum biryani, haleem, mandi & late-night food trails across Hyderabad'),
  ('hitech-jobs', 'HITEC Jobs & Referrals', 'tech', 'Referrals, open tech roles, interview prep & career talk in Hyderabad'),
  ('hyd-builders', 'Hyderabad Builders', 'ai', 'AI engineers, indie hackers, weekend shippers & demo nights'),
  ('kbr-sunday-runs', 'Weekend Runs & Meetups', 'meetups', 'Morning runs, cycling clubs & casual community meetups'),
  ('chai-and-cafes', 'Chai & Work Cafes', 'cafes', 'Irani chai stops, specialty roasters & work-friendly cafes'),
  ('hyd-gamers', 'Hyderabad Gamers', 'gaming', 'Valorant, BGMI, EA FC, CS2 squads & weekend LAN nights')
on conflict (city_slug, slug) do nothing;

do $$
declare
  founder_uid uuid;
begin
  select p.id into founder_uid
  from public.profiles p
  where p.username = 'luffyxroy'
  limit 1;

  insert into public.circles (
    city_slug,
    name,
    slug,
    category,
    description,
    visibility,
    join_question,
    created_by
  )
  values
    (
      'hyderabad',
      'Deccan Weekend Riders',
      'deccan-weekend-riders',
      'Bike Rides',
      'Sunday dawn rides to Ananthagiri Hills, Vikarabad & Gandipet.',
      'public',
      'What bike do you ride and where in Hyderabad do you start?',
      founder_uid
    ),
    (
      'hyderabad',
      'HITEC Founders & Referrals',
      'hitech-founders-referrals',
      'Companies & Jobs',
      'Warm referrals, hiring threads, and builder meetups across HITEC City.',
      'public',
      'What role or team are you building or looking for?',
      founder_uid
    ),
    (
      'hyderabad',
      'Gachibowli Turf & Badminton',
      'gachibowli-turf-badminton',
      'Sports',
      'Evening badminton courts, 7v7 football turfs, and weekend games.',
      'public',
      'Which sport and time slot works best for you?',
      founder_uid
    ),
    (
      'hyderabad',
      'Irani Chai & Midnight Biryani',
      'irani-chai-midnight-biryani',
      'Food & Chai',
      'Old City chai crawls, café tables, and late-night biryani trails.',
      'public',
      'What is your go-to chai or biryani spot in Hyderabad?',
      founder_uid
    )
  on conflict (city_slug, slug) do nothing;
end $$;

-- ============================================================================
-- 8. FOUNDER BOOTSTRAP (Run after @luffyxroy signs up / completes onboarding)
-- ============================================================================
-- update public.profiles set role = 'founder' where username = 'luffyxroy';

notify pgrst, 'reload schema';
