-- ============================================================================
-- Section 6 — Circle Interest Signals
-- Fully idempotent: safe to re-run.
-- ============================================================================

create table if not exists public.circle_interest_signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  city_slug text not null default 'hyderabad',
  signal_type text not null check (signal_type in ('view', 'like', 'search', 'join')),
  category text,
  keyword text,
  circle_id uuid,
  weight numeric(4,2) not null default 1.0,
  created_at timestamptz not null default now()
);

create index if not exists circle_interest_signals_user_city_created_idx
  on public.circle_interest_signals (user_id, city_slug, created_at desc);

create index if not exists circle_interest_signals_user_type_idx
  on public.circle_interest_signals (user_id, signal_type);

alter table public.circle_interest_signals enable row level security;

revoke all on public.circle_interest_signals from anon;
grant select, insert, delete on public.circle_interest_signals to authenticated, service_role;

drop policy if exists "circle_interest_signals_select_own" on public.circle_interest_signals;
create policy "circle_interest_signals_select_own"
  on public.circle_interest_signals for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "circle_interest_signals_insert_own" on public.circle_interest_signals;
create policy "circle_interest_signals_insert_own"
  on public.circle_interest_signals for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "circle_interest_signals_delete_own" on public.circle_interest_signals;
create policy "circle_interest_signals_delete_own"
  on public.circle_interest_signals for delete
  to authenticated
  using (auth.uid() = user_id);
