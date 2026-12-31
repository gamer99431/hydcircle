-- Keep the existing visibility column as the input to feed and privacy RLS.
alter table public.posts
  add column if not exists tagged_circle_id uuid references public.circles(id) on delete set null,
  add column if not exists audience text default 'public';

create index if not exists posts_tagged_circle_idx on public.posts (tagged_circle_id);

-- Backfilling visibility metadata must not mark old posts as edited.
do $$
declare
  stamp_edits boolean := exists (
    select 1 from pg_trigger where tgrelid = 'public.posts'::regclass
    and tgname = 'trg_posts_updated_at' and tgenabled = 'O'
  );
begin
  if stamp_edits then
    alter table public.posts disable trigger trg_posts_updated_at;
  end if;
  update public.posts
  set audience = case when visibility = 'private' then 'following' else 'public' end
  where audience is null or (visibility = 'private' and audience = 'public');
  if stamp_edits then
    alter table public.posts enable trigger trg_posts_updated_at;
  end if;
end $$;

alter table public.posts
  alter column audience set default 'public',
  alter column audience set not null;

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.posts'::regclass and conname = 'posts_audience_check') then
    alter table public.posts add constraint posts_audience_check check (
      (audience in ('public', 'both') and visibility = 'public')
      or (audience = 'following' and visibility = 'private')
    );
  end if;
end $$;

-- Older clients write only visibility. Never widen a private insert, even
-- when the audience column has taken its default.
create or replace function public.sync_post_audience()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.audience = 'following' then
    new.visibility := 'private';
  elsif new.visibility = 'private' and new.audience = 'public' then
    new.audience := 'following';
  elsif tg_op = 'UPDATE' and new.visibility <> old.visibility
        and new.audience = old.audience then
    new.audience := case when new.visibility = 'private' then 'following' else 'public' end;
  end if;
  return new;
end $$;

drop trigger if exists sync_post_audience on public.posts;
create trigger sync_post_audience before insert or update of visibility on public.posts
for each row execute function public.sync_post_audience();

create table if not exists public.post_user_tags (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  tagged_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, tagged_user_id)
);
create index if not exists post_user_tags_post_idx on public.post_user_tags (post_id);
create index if not exists post_user_tags_user_idx on public.post_user_tags (tagged_user_id);
alter table public.post_user_tags enable row level security;
grant select, insert, delete on public.post_user_tags to authenticated;

-- The subqueries run as the caller, inheriting all parent post read policies.
drop policy if exists post_user_tags_read on public.post_user_tags;
create policy post_user_tags_read on public.post_user_tags for select
  using (exists (select 1 from public.posts p where p.id = post_id));

drop policy if exists post_user_tags_insert on public.post_user_tags;
create policy post_user_tags_insert on public.post_user_tags for insert to authenticated
  with check (exists (select 1 from public.posts p
                      where p.id = post_id and p.author_id = (select auth.uid())));

drop policy if exists post_user_tags_delete on public.post_user_tags;
create policy post_user_tags_delete on public.post_user_tags for delete to authenticated
  using (exists (select 1 from public.posts p
                 where p.id = post_id and p.author_id = (select auth.uid())));

-- Publish the post and its tags in one transaction. A bad tag rolls back the
-- post as well, and Realtime readers always see the complete set of tags.
create or replace function public.publish_tagged_post(p_post jsonb, p_tagged_user_ids uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  new_id uuid;
begin
  insert into public.posts (
    author_id, city_slug, audience, content, post_type, media_items, media_url,
    media_type, payload, hashtags, mentions, tagged_circle_id
  ) values (
    auth.uid(), p_post->>'city_slug', coalesce(p_post->>'audience', 'public'),
    coalesce(p_post->>'content', ''), coalesce(p_post->>'post_type', 'text'),
    coalesce(p_post->'media_items', '[]'::jsonb), p_post->>'media_url',
    p_post->>'media_type', coalesce(p_post->'payload', '{}'::jsonb),
    array(select jsonb_array_elements_text(case when jsonb_typeof(p_post->'hashtags') = 'array' then p_post->'hashtags' else '[]'::jsonb end)),
    array(select jsonb_array_elements_text(case when jsonb_typeof(p_post->'mentions') = 'array' then p_post->'mentions' else '[]'::jsonb end)),
    nullif(btrim(coalesce(p_post->>'tagged_circle_id', '')), '')::uuid
  ) returning id into new_id;

  insert into public.post_user_tags (post_id, tagged_user_id)
    select distinct new_id, tag_id
    from unnest(coalesce(p_tagged_user_ids, '{}'::uuid[])) as tags(tag_id)
    where tag_id is not null;
  return new_id;
end $$;
revoke all on function public.publish_tagged_post(jsonb, uuid[]) from public;
grant execute on function public.publish_tagged_post(jsonb, uuid[]) to authenticated;
