-- ============================================================
-- SCP Scraper — Supabase schema
-- Run this in the Supabase SQL editor or via supabase db push
-- ============================================================

-- Enable pg_trgm for fast text search on article content
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- Articles
-- ------------------------------------------------------------
create table if not exists scp_articles (
  scp_id        text        primary key,           -- e.g. "SCP-173"
  scp_number    integer     not null unique,
  title         text        not null,
  url           text        not null,
  object_class  text,                              -- Safe / Euclid / Keter / etc.
  content_html  text,
  content_text  text,
  rating        integer,
  series        text,                              -- "I" | "II" | ...
  scraped_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Keep updated_at current automatically
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists scp_articles_updated_at on scp_articles;
create trigger scp_articles_updated_at
  before update on scp_articles
  for each row execute function update_updated_at();

-- Full-text search index on title + plain text content
create index if not exists scp_articles_fts
  on scp_articles
  using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content_text, '')));

-- Trigram index for ILIKE / partial-match queries
create index if not exists scp_articles_trgm
  on scp_articles
  using gin (title gin_trgm_ops);

create index if not exists scp_articles_object_class
  on scp_articles (object_class);

create index if not exists scp_articles_series
  on scp_articles (series);

-- ------------------------------------------------------------
-- Tags
-- ------------------------------------------------------------
create table if not exists scp_tags (
  slug text primary key,
  name text not null
);

-- ------------------------------------------------------------
-- Article ↔ Tag join table
-- ------------------------------------------------------------
create table if not exists scp_article_tags (
  scp_id   text references scp_articles (scp_id) on delete cascade,
  tag_slug text references scp_tags     (slug)   on delete cascade,
  primary key (scp_id, tag_slug)
);

create index if not exists scp_article_tags_tag_slug
  on scp_article_tags (tag_slug);

-- ------------------------------------------------------------
-- Row Level Security
-- (Public read — your Next.js app uses the anon key for reads)
-- ------------------------------------------------------------
alter table scp_articles    enable row level security;
alter table scp_tags        enable row level security;
alter table scp_article_tags enable row level security;

-- Public read policies
create policy "Public read articles"
  on scp_articles for select using (true);

create policy "Public read tags"
  on scp_tags for select using (true);

create policy "Public read article tags"
  on scp_article_tags for select using (true);

-- No public write — the scraper uses the service role key which bypasses RLS