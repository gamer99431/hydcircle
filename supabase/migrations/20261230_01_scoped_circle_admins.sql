-- ============================================================================
-- Section 1 — Scoped Circle Admins
-- ============================================================================
-- Idempotent migration:
--   1. Creates public.circle_admins with RLS.
--   2. Replaces public.is_circle_admin with the creator-or-granted-admin check.
--   3. Re-creates dependent circle RLS policies and notification trigger.
--   4. Seeds existing non-creator circle_members admins into circle_admins.
-- ============================================================================

create table if not exists public.circle_admins (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (circle_id, user_id)
);

create index if not exists circle_admins_circle_idx
  on public.circle_admins (circle_id);
create index if not exists circle_admins_user_idx
  on public.circle_admins (user_id);

alter table public.circle_admins enable row level security;

revoke all on public.circle_admins from anon;
grant select, insert, update, delete on public.circle_admins to authenticated, service_role;

-- Drop every policy that references the old is_circle_admin signature before
-- replacing the helper function (Postgres identifies functions by arg types,
-- and parameter-name changes require a drop + recreate).
drop policy if exists "circles_update_admin" on public.circles;
drop policy if exists "circles_delete_admin" on public.circles;
drop policy if exists "circle_members_insert_allowed" on public.circle_members;
drop policy if exists "circle_members_delete_self_or_admin" on public.circle_members;
drop policy if exists "circle_join_requests_select_own_or_admin" on public.circle_join_requests;
drop policy if exists "circle_join_requests_update_applicant_or_admin" on public.circle_join_requests;
drop policy if exists "circle_join_requests_delete_applicant_or_admin" on public.circle_join_requests;
drop policy if exists "circle_discussions_delete_author_or_admin" on public.circle_discussions;
drop policy if exists "circle_admins_select_authenticated" on public.circle_admins;
drop policy if exists "circle_admins_insert_allowed" on public.circle_admins;
drop policy if exists "circle_admins_update_allowed" on public.circle_admins;
drop policy if exists "circle_admins_delete_allowed" on public.circle_admins;

drop function if exists public.is_circle_admin(uuid, uuid);

-- Platform founder helper (supports role = 'founder' and @luffyxroy).
create or replace function public.is_platform_founder(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id is not null
     and exists (
       select 1
       from public.profiles p
       where p.id = p_user_id
         and (
           p.role = 'founder'
           or lower(coalesce(p.username, '')) = 'luffyxroy'
         )
     );
$$;

-- Scoped circle admin check: circle creator OR an explicitly granted
-- circle_admins row for that exact circle.
create or replace function public.is_circle_admin(
  p_circle_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_circle_id is not null
     and p_user_id is not null
     and (
       exists (
         select 1
         from public.circles c
         where c.id = p_circle_id
           and c.created_by = p_user_id
       )
       or exists (
         select 1
         from public.circle_admins ca
         where ca.circle_id = p_circle_id
           and ca.user_id = p_user_id
       )
     );
$$;

grant execute on function public.is_platform_founder(uuid) to authenticated;
grant execute on function public.is_circle_admin(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Scoped circle_admins RLS
-- ----------------------------------------------------------------------------
drop policy if exists "circle_admins_select_authenticated" on public.circle_admins;
create policy "circle_admins_select_authenticated"
  on public.circle_admins for select
  to authenticated
  using (true);

drop policy if exists "circle_admins_insert_allowed" on public.circle_admins;
create policy "circle_admins_insert_allowed"
  on public.circle_admins for insert
  to authenticated
  with check (
    auth.uid() is not null
    and (
      exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
      or public.is_circle_admin(circle_id, auth.uid())
      or public.is_platform_founder(auth.uid())
    )
  );

drop policy if exists "circle_admins_update_allowed" on public.circle_admins;
create policy "circle_admins_update_allowed"
  on public.circle_admins for update
  to authenticated
  using (
    auth.uid() is not null
    and public.is_not_suspended(auth.uid())
    and (
      exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
      or public.is_circle_admin(circle_id, auth.uid())
      or public.is_platform_founder(auth.uid())
    )
  )
  with check (
    auth.uid() is not null
    and public.is_not_suspended(auth.uid())
    and (
      exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
      or public.is_circle_admin(circle_id, auth.uid())
      or public.is_platform_founder(auth.uid())
    )
  );

drop policy if exists "circle_admins_delete_allowed" on public.circle_admins;
create policy "circle_admins_delete_allowed"
  on public.circle_admins for delete
  to authenticated
  using (
    auth.uid() is not null
    and public.is_not_suspended(auth.uid())
    and (
      exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
      or public.is_circle_admin(circle_id, auth.uid())
      or public.is_platform_founder(auth.uid())
    )
    and not exists (
      select 1
      from public.circles c
      where c.id = circle_id
        and c.created_by = user_id
    )
    and not public.is_platform_founder(user_id)
  );

-- ----------------------------------------------------------------------------
-- Re-create dependent circle policies using the new is_circle_admin signature
-- ----------------------------------------------------------------------------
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

create policy "circles_delete_admin"
  on public.circles for delete
  to authenticated
  using (
    (public.is_circle_admin(id, auth.uid()) or public.is_staff(auth.uid()))
    and public.is_not_suspended(auth.uid())
  );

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

create policy "circle_members_delete_self_or_admin"
  on public.circle_members for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

create policy "circle_join_requests_select_own_or_admin"
  on public.circle_join_requests for select
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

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

create policy "circle_join_requests_delete_applicant_or_admin"
  on public.circle_join_requests for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
  );

create policy "circle_discussions_delete_author_or_admin"
  on public.circle_discussions for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_circle_admin(circle_id, auth.uid())
    or public.is_staff(auth.uid())
  );

-- ----------------------------------------------------------------------------
-- Notify creator + scoped circle admins about pending join applications
-- ----------------------------------------------------------------------------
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
      select distinct recipient_id
      from (
        select cm.user_id as recipient_id
        from public.circle_members cm
        where cm.circle_id = new.circle_id
          and cm.role = 'admin'
        union
        select ca.user_id as recipient_id
        from public.circle_admins ca
        where ca.circle_id = new.circle_id
        union
        select c.created_by as recipient_id
        from public.circles c
        where c.id = new.circle_id
          and c.created_by is not null
      ) recipients
      where recipient_id is not null
        and recipient_id <> new.user_id
    loop
      insert into public.notifications (
        recipient_id,
        actor_id,
        kind,
        circle_id,
        message
      )
      values (
        admin_rec.recipient_id,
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

-- ----------------------------------------------------------------------------
-- Seed existing non-creator circle_members admins so delegated admins keep
-- working after is_circle_admin switches to circle_admins membership.
-- ----------------------------------------------------------------------------
insert into public.circle_admins (circle_id, user_id, granted_by, created_at)
select
  cm.circle_id,
  cm.user_id,
  c.created_by,
  cm.joined_at
from public.circle_members cm
join public.circles c on c.id = cm.circle_id
where cm.role = 'admin'
  and (c.created_by is null or cm.user_id <> c.created_by)
on conflict (circle_id, user_id) do nothing;

-- ----------------------------------------------------------------------------
-- Realtime publication (safe/idempotent)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'circle_admins'
  ) then
    begin
      alter publication supabase_realtime add table public.circle_admins;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;
