# Setup

## Prerequisites

- Node.js 20+ (or Bun 1.1+)
- A Postgres database with the `pgvector` extension — a Supabase project is the
  expected target
- API keys for the integrations you want active (see `.env.example`)

## 1. Clone and install

```sh
git clone <this-repository-url>
cd <repository-name>
bun install     # or: npm install
```

## 2. Environment

```sh
cp .env.example .env
```

Fill in the values. Nothing in this repository contains real keys. The
`SUPABASE_SERVICE_ROLE_KEY` is server-only — never expose it to the browser or
prefix it with `VITE_`.

Minimum for a first local run: the four `VITE_SUPABASE_*` values, the matching
server `SUPABASE_*` values and `LOVABLE_API_KEY`. Sarvam, Apify, Google Maps,
Telegram and WhatsApp are optional — those features degrade gracefully when the
key is absent.

## 3. Database

Apply every migration in `supabase/migrations/` in filename order, e.g.

```sh
supabase link --project-ref <your-project-ref>
supabase db push
```

or run the SQL files directly against your database. They create the schemes,
profiles, conversations, messages, scheme-results, audio-guide, OTP and
ingestion-run tables, the `match_schemes` vector function, RLS policies and
grants.

## 4. Run

```sh
bun run dev        # http://localhost:8080
bun run build      # production build
bun run preview    # serve the production build
bun run lint
```

## 5. Populate the scheme knowledge base

1. Import the seed catalogue and run enrichment through the maintenance endpoint
   `POST /api/public/admin/scheme-enrichment`, authorised with
   `SCHEME_MAINTENANCE_TOKEN`.
2. Enrichment discovers official pages, scrapes them via Apify, validates,
   deduplicates, marks verified records and embeds them.

## 6. Telegram bot (optional)

Create a bot with BotFather, set `TELEGRAM_API_KEY`, and point the bot webhook at
`https://<your-domain>/api/public/telegram/webhook`. Each user then links their
chat once with `/start <code>`.

## 7. Google Maps (optional)

Enable the Places API for `GOOGLE_MAPS_API_KEY`; without it the nearby-centre
lookup falls back to generic map search links.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| `Sarvam STT 402 insufficient_quota` | Sarvam credits exhausted — the Lovable AI voice fallback takes over |
| `Unauthorized: No authorization header` | No active session — sign in again at `/auth` |
| Scraper returns "Page not found" | Government portal blocked the request; retry — crawls use an India proxy |
| Empty scheme results | Knowledge base not yet enriched/embedded |