alter table public.profiles
  add column if not exists is_black_tick_verified boolean not null default false,
  add column if not exists verified_at timestamptz;

-- Keep the existing public projection (no contact or other private fields).
create or replace view public.public_profiles as
select id, username, avatar_url, avatar_icon, bio, interests, socials, is_private,
       dm_policy, presence, status_text, role, is_suspended, profile_completed,
       last_seen_at, created_at, active_city, joined_cities, presence_state,
       manual_offline, is_black_tick_verified, verified_at
from public.profiles;

-- Profile owners can edit their profile, but cannot award themselves a tick.
create or replace function public.guard_black_tick_fields()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_black_tick_verified := false;
      new.verified_at := null;
    elsif new.is_black_tick_verified is distinct from old.is_black_tick_verified
       or new.verified_at is distinct from old.verified_at then
      raise exception 'Verification is managed by CityCircle' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_black_tick_fields on public.profiles;
create trigger guard_black_tick_fields before insert or update of is_black_tick_verified, verified_at
on public.profiles for each row execute function public.guard_black_tick_fields();

-- Match get_profile_counts: only accepted, non-suspended followers count.
-- Serialize concurrent approvals for one profile and retain the first unlock.
create or replace function public.sync_black_tick_verification(target_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles
    where id = target_user_id and not is_black_tick_verified for no key update;
  if not found then return; end if;
  if exists (
    select 1 from public.follows f
    join public.profiles p on p.id = f.follower_id
    where f.following_id = target_user_id and f.status = 'accepted' and not p.is_suspended
    limit 1 offset 9999
  ) then
    update public.profiles set is_black_tick_verified = true, verified_at = now()
      where id = target_user_id;
  end if;
end $$;
revoke all on function public.sync_black_tick_verification(uuid) from public, anon;
grant execute on function public.sync_black_tick_verification(uuid) to authenticated;

-- A private account going public can accept thousands of requests in one UPDATE.
-- Count just once per affected account, rather than once per follow.
create or replace function public.sync_follow_black_ticks()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  for target in select distinct following_id from changed_follows
                where status = 'accepted' order by following_id loop
    perform public.sync_black_tick_verification(target);
  end loop;
  return null;
end $$;
revoke all on function public.sync_follow_black_ticks() from public, anon, authenticated;

drop trigger if exists black_tick_new_follow on public.follows;
create trigger black_tick_new_follow after insert on public.follows
referencing new table as changed_follows
for each statement execute function public.sync_follow_black_ticks();
drop trigger if exists black_tick_accepted_follow on public.follows;
create trigger black_tick_accepted_follow after update on public.follows
referencing new table as changed_follows
for each statement execute function public.sync_follow_black_ticks();

update public.profiles set is_black_tick_verified = true, verified_at = now()
where not is_black_tick_verified and id in (
  select f.following_id from public.follows f
  join public.profiles p on p.id = f.follower_id
  where f.status = 'accepted' and not p.is_suspended
  group by f.following_id having count(*) >= 10000
);

alter table public.posts
  add column if not exists is_pinned boolean not null default false,
  add column if not exists pinned_at timestamptz;

update public.posts set pinned_at = created_at where is_pinned and pinned_at is null;
create index if not exists posts_author_pins_idx
  on public.posts (author_id, is_pinned desc, pinned_at desc, created_at desc);

-- Stamp pins on the server, including writes from older clients.
create or replace function public.stamp_post_pin()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.is_pinned then new.pinned_at := null;
  elsif tg_op = 'INSERT' or not old.is_pinned then new.pinned_at := now();
  else new.pinned_at := old.pinned_at;
  end if;
  return new;
end $$;
drop trigger if exists stamp_post_pin on public.posts;
create trigger stamp_post_pin before insert or update of is_pinned, pinned_at on public.posts
for each row execute function public.stamp_post_pin();

alter table public.posts enable row level security;
drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts for update to authenticated
  using (author_id = (select auth.uid()) and public.is_not_suspended((select auth.uid())))
  with check (author_id = (select auth.uid()) and public.is_not_suspended((select auth.uid())));
drop policy if exists posts_delete_own_or_staff on public.posts;
drop policy if exists posts_delete_own on public.posts;
create policy posts_delete_own on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- Preserve the existing cross-city profile privacy gate and sort BEFORE limiting.
create or replace function public.profile_public_posts(author uuid) returns setof public.posts
language sql stable security definer set search_path = '' as $$
  select p.* from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where (select auth.uid()) is not null and p.author_id = author
    and p.visibility = 'public'
    and not public.is_blocked((select auth.uid()), author)
    and (not pr.is_private or public.can_view_private_content((select auth.uid()), author)
         or public.is_staff((select auth.uid())))
  order by p.is_pinned desc, p.pinned_at desc, p.created_at desc, p.id desc limit 120
$$;
revoke all on function public.profile_public_posts(uuid) from public, anon;
grant execute on function public.profile_public_posts(uuid) to authenticated;
