-- ==========================================================================
-- BrihatBhaarat — Supabase Schema (3 Tables + 1 Auto-Computed View + RLS)
-- Run this entire file in Supabase Dashboard → SQL Editor → New Query → Run
-- ==========================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- --------------------------------------------------------------------------
-- 1. PROFILES (public contributor card & credibility metadata)
-- --------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text,
  profession text,               -- e.g. 'CA', 'Founder', 'Lawyer', 'CS'
  experience_years int check (experience_years >= 0 and experience_years <= 80),
  bio text,
  external_link text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-zA-Z0-9_-]{3,30}$')
);

-- --------------------------------------------------------------------------
-- 2. GUIDES (hybrid JSON envelope + compressed Markdown body)
-- --------------------------------------------------------------------------
create table if not exists public.guides (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  author_id uuid references public.profiles(id) on delete set null,
  guest_name text,               -- e.g. 'Anonymous CS, Ahmedabad'
  category_tags text[] not null default '{}',
  body_md text not null,         -- dense compressed Markdown body
  structured_meta jsonb not null default '{}'::jsonb,
  -- structured_meta holds:
  -- { summary_tldr, entity_tags[], state_tags[], law_references[],
  --   checklist_steps[], credibility_flags[], information_density_score }
  ai_score int not null default 0 check (ai_score >= 0 and ai_score <= 100),
  status text not null default 'needs_review' check (status in ('verified', 'needs_review')),
  upvotes int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_guides_status on public.guides(status);
create index if not exists idx_guides_created_at on public.guides(created_at desc);
create index if not exists idx_guides_author_id on public.guides(author_id);
create index if not exists idx_guides_tags on public.guides using gin(category_tags);

-- --------------------------------------------------------------------------
-- 3. COMMENTS (Reddit-like collapsible directory tree per guide)
-- --------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.guides(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  guest_name text,
  body text not null,
  upvotes int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_comments_guide_id on public.comments(guide_id);
create index if not exists idx_comments_parent_id on public.comments(parent_id);

-- --------------------------------------------------------------------------
-- 4. CONTRIBUTOR STATS (auto-computed SQL View so counts never drift)
-- --------------------------------------------------------------------------
create or replace view public.contributor_stats as
select
  p.id as profile_id,
  p.username,
  count(distinct g.id)::int as guides_published,
  count(distinct g.id) filter (where g.status = 'verified')::int as verified_guides,
  (
    coalesce((select sum(g2.upvotes) from public.guides g2 where g2.author_id = p.id), 0)
    + coalesce((select sum(c.upvotes) from public.comments c where c.author_id = p.id), 0)
  )::int as total_upvotes,
  case
    when count(distinct g.id) filter (where g.status = 'verified') >= 5 then 'Domain Mentor'
    when count(distinct g.id) filter (where g.status = 'verified') >= 1 then 'Verified Contributor'
    else 'Contributor'
  end as tier
from public.profiles p
left join public.guides g on g.author_id = p.id
group by p.id, p.username;

-- --------------------------------------------------------------------------
-- 5. AUTO-CREATE PROFILE ON SIGNUP (Email OTP / Google OAuth)
-- --------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
begin
  base_username := regexp_replace(split_part(coalesce(new.email, 'user'), '@', 1), '[^a-zA-Z0-9_-]', '', 'g');
  if char_length(base_username) < 3 then
    base_username := 'founder';
  end if;
  final_username := left(base_username, 22) || '_' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.profiles (id, username, full_name)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', base_username)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------------------------------------
-- 6. ATOMIC UPVOTE RPCs (safe for anon + authenticated users)
-- --------------------------------------------------------------------------
create or replace function public.increment_guide_upvote(target_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count int;
begin
  update public.guides set upvotes = upvotes + 1 where id = target_id returning upvotes into new_count;
  return coalesce(new_count, 0);
end;
$$;

create or replace function public.increment_comment_upvote(target_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count int;
begin
  update public.comments set upvotes = upvotes + 1 where id = target_id returning upvotes into new_count;
  return coalesce(new_count, 0);
end;
$$;

-- --------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS)
-- --------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.guides enable row level security;
alter table public.comments enable row level security;

-- PROFILES: anyone can read; only owner can insert/update their own profile
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read" on public.profiles
  for select using (true);

drop policy if exists "profiles_owner_insert" on public.profiles;
create policy "profiles_owner_insert" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- GUIDES: anyone can read verified guides (+ owners can read their own needs_review drafts)
drop policy if exists "guides_public_read" on public.guides;
create policy "guides_public_read" on public.guides
  for select using (status = 'verified' or auth.uid() = author_id or author_id is null);

-- Anyone (anon or logged-in) can submit guides, enforcing author_id matches session
drop policy if exists "guides_open_insert" on public.guides;
create policy "guides_open_insert" on public.guides
  for insert with check (
    (auth.uid() is null and author_id is null)
    or (auth.uid() is not null and (author_id = auth.uid() or author_id is null))
  );

-- Only logged-in owner can edit/delete their own guides
drop policy if exists "guides_owner_update" on public.guides;
create policy "guides_owner_update" on public.guides
  for update using (auth.uid() = author_id) with check (auth.uid() = author_id);

drop policy if exists "guides_owner_delete" on public.guides;
create policy "guides_owner_delete" on public.guides
  for delete using (auth.uid() = author_id);

-- COMMENTS: public read; open insert for anon + logged-in; owner delete
drop policy if exists "comments_public_read" on public.comments;
create policy "comments_public_read" on public.comments
  for select using (true);

drop policy if exists "comments_open_insert" on public.comments;
create policy "comments_open_insert" on public.comments
  for insert with check (
    (auth.uid() is null and author_id is null)
    or (auth.uid() is not null and (author_id = auth.uid() or author_id is null))
  );

drop policy if exists "comments_owner_delete" on public.comments;
create policy "comments_owner_delete" on public.comments
  for delete using (auth.uid() = author_id);

grant execute on function public.increment_guide_upvote(uuid) to anon, authenticated;
grant execute on function public.increment_comment_upvote(uuid) to anon, authenticated;
