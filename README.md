# SCP Scraper

Scrapes the [SCP Wiki](https://scp-wiki.wikidot.com) and loads articles into a Supabase database. Built with native `fetch`, Cheerio, and `@supabase/supabase-js`.

## Requirements

- Node.js ≥ 21 (uses `--env-file` and native `fetch`)
- A Supabase project

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

Run `supabase/schema.sql` in your Supabase project's SQL editor. It creates:

- `scp_articles` — the main article table with FTS indexes
- `scp_tags` — normalised tag list
- `scp_article_tags` — many-to-many join table
- RLS policies (public read, service-role-only write)

### 3. Configure environment

```bash
cp .env.example .env
```

Fill in your values:

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Your project URL from Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (secret — never expose this in the browser) |
| `CONCURRENCY` | Parallel requests (default: `3` — be polite to Wikidot) |
| `REQUEST_DELAY_MS` | Delay between requests in ms (default: `1500`) |
| `BASE_URL` | Wiki base URL (default: `https://scp-wiki.wikidot.com`) |

### 4. Run

**Full scrape (all series):**
```bash
npm start
```

**Dev — Series I only:**
```bash
MAX_SERIES=1 npm start
```

**Test a single article:**
```bash
npm run scrape:article /scp-173
```

**Discover URLs only (no DB writes):**
```bash
npm run scrape:index
```

**Watch mode (re-runs on file change):**
```bash
npm run dev
```

## Project structure

```
scp-scraper/
├── src/
│   ├── index.js                  # Entry point — orchestrates a full run
│   ├── scrapers/
│   │   ├── indexScraper.js       # Discovers article URLs from series pages
│   │   └── articleScraper.js     # Fetches, parses, and upserts articles
│   ├── parsers/
│   │   └── articleParser.js      # All Cheerio DOM logic lives here
│   ├── db/
│   │   └── client.js             # Supabase client + all write operations
│   ├── utils/
│   │   ├── http.js               # fetch wrapper (retry, delay, user-agent)
│   │   └── logger.js             # Structured console logger
│   └── types/
│       └── scp.js                # JSDoc typedefs (ScpArticle, ScrapeResult…)
├── supabase/
│   └── schema.sql                # Run once to set up the database
├── .env.example
└── package.json
```

## Data model

### `scp_articles`

| Column | Type | Notes |
|---|---|---|
| `scp_id` | text PK | `"SCP-173"` |
| `scp_number` | integer | `173` |
| `title` | text | Display title, SCP ID stripped |
| `url` | text | Canonical wiki URL |
| `object_class` | text | Safe / Euclid / Keter / etc. |
| `content_html` | text | Sanitised article HTML |
| `content_text` | text | Plain text for full-text search |
| `rating` | integer | Community rating at scrape time |
| `series` | text | `"I"` – `"VIII+"` |
| `scraped_at` | timestamptz | When this record was last fetched |

### `scp_tags` / `scp_article_tags`

Normalised tag storage with a join table. Query articles by tag:

```sql
select a.*
from scp_articles a
join scp_article_tags at on at.scp_id = a.scp_id
where at.tag_slug = 'keter';
```

## Full-text search

```sql
select scp_id, title
from scp_articles
where to_tsvector('english', title || ' ' || coalesce(content_text, ''))
   @@ plainto_tsquery('english', 'cognitohazard antimemetic');
```

## Notes on rate limiting

The scraper is intentionally conservative:

- **1.5s delay** between every request
- **3 concurrent** requests at most
- Retries with linear back-off on transient errors

Adjust `CONCURRENCY` and `REQUEST_DELAY_MS` if needed, but please don't hammer Wikidot.