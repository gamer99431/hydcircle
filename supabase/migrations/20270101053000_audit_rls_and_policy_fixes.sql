-- ============================================================================
-- Audit RLS & Policy Fixes (2027-01-01)
-- Fixes confirmed live policy regressions across public visibility, staff
-- moderation deletes, and direct 18+ circle/discussion SELECT isolation.
-- Idempotent and safe to re-run.
-- ============================================================================

-- 1. Public posts, public stories, and accepted follows must read `is_private`
--    from `public.public_profiles` rather than owner/staff-only `public.profiles`.
drop policy if exists "posts_select_visible" on public.posts;
create policy "posts_select_visible"
  on public.posts for select
  using (
    public.is_staff((select auth.uid()))
    or (
      visibility = 'public'
      and ((select auth.uid()) is null or not public.is_blocked((select auth.uid()), author_id))
      and (
        exists (
          select 1
          from public.public_profiles pr
          where pr.id = posts.author_id
            and pr.is_private = false
        )
        or public.can_view_private_content((select auth.uid()), author_id)
      )
    )
    or (
      visibility = 'private'
      and public.can_view_private_content((select auth.uid()), author_id)
    )
  );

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
              exists (
                select 1
                from public.public_profiles pr
                where pr.id = stories.author_id
                  and pr.is_private = false
              )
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
        exists (
          select 1
          from public.public_profiles p
          where p.id = follows.following_id
            and p.is_private = false
        )
        or public.is_following((select auth.uid()), following_id)
        or exists (
          select 1
          from public.public_profiles p
          where p.id = follows.follower_id
            and p.is_private = false
        )
        or public.is_following((select auth.uid()), follower_id)
      )
    )
  );

-- 2. Restore staff moderation delete capability on `public.posts` (dropped when
--    migration 20261230140300 recreated `posts_delete_own`).
drop policy if exists "posts_delete_own" on public.posts;
drop policy if exists "posts_delete_own_or_staff" on public.posts;
create policy "posts_delete_own_or_staff"
  on public.posts for delete
  using (
    author_id = (select auth.uid())
    or public.is_staff((select auth.uid()))
  );

-- 3. Enforce Section 8 18+ safety on direct SELECTs of `public.circles`,
--    `public.circle_members`, and `public.circle_discussions` while keeping
--    creators, circle admins, and staff able to manage their own circles.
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
