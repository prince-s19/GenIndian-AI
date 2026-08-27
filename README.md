# GenIndian AI — Voice Aid India

A voice-first, multilingual assistant that helps Indian citizens discover the
government welfare schemes they are actually eligible for, explains them in
their own language, and delivers a shareable report, a 2-minute audio guide and
nearby e-Sevai Maiyam / CSC locations straight to Telegram.

**Live demo:** `<LIVE_DEMO_URL_PLACEHOLDER>`

---

## 1. Project overview

GenIndian AI turns "which government scheme can I get?" into a short spoken
conversation. The citizen speaks in Tamil, Hindi, English or another supported
language; the assistant retrieves verified scheme evidence from an official
scheme knowledge base, runs a deterministic eligibility engine over published
rules, and answers with a fixed, easy-to-follow template — benefit, eligibility,
documents, how to apply, nearby help.

## 2. Problem

- India publishes 4,700+ central and state welfare schemes across scattered portals.
- Eligibility rules are dense, in English-heavy legalese, and change often.
- The people who need schemes most are often low-literacy, mobile-only, and
  non-English speakers — search engines and PDF circulars do not reach them.
- Even when a scheme is found, citizens do not know which documents to carry or
  where the nearest service centre is.

## 3. Solution

A single voice conversation that:

1. Listens in the citizen's own language (Sarvam STT, Lovable AI fallback).
2. Retrieves **verified** scheme records only (RAG over pgvector embeddings).
3. Applies published eligibility rules deterministically — the LLM explains
   evidence, it never invents scheme facts.
4. Speaks the answer back (Sarvam TTS) and renders it in one standard template.
5. Generates a ~2-minute audio guide of the scheme.
6. Auto-delivers exactly three Telegram messages: report + documents, audio
   podcast, nearby e-Sevai Maiyam map links (Google Places).

## 4. Features

- Voice-first assistant with silence detection and no-overlap playback
- Strict language locking (UI + answers follow the chosen language)
- Verified-only RAG over an official scheme knowledge base
- Deterministic eligibility engine + scheme-scoped follow-up questions
- Standardised response template, versioned for reproducibility
- Automatic 2-minute audio guide generation
- Telegram delivery (3 messages, ordered, idempotent per chat)
- Nearby e-Sevai Maiyam / CSC lookup via Google Places
- Saved citizen profile reused across chats (no repeat questioning)
- Chat history with resume
- Targeted, on-demand Apify scraping of official pages (never bulk-crawls per question)
- MCP server exposing scheme search / eligibility tools

## 5. Architecture

See [docs/architecture.md](docs/architecture.md).

```
Browser (React + TanStack Start)
  → server functions (createServerFn)
    → LangGraph agent
      → RAG retrieval (pgvector) → verified schemes
      → eligibility engine (published rules)
      → Gemini via Lovable AI Gateway (explanation only)
      → Sarvam TTS  → audio guide
      → Google Places → nearby centres
      → Telegram / WhatsApp delivery
  ↳ Lovable Cloud (Postgres + Auth + Storage + RLS)
Offline: Apify → official gov pages → normalise → verify → embed
```

## 6. Tech stack

See [docs/tech-stack.md](docs/tech-stack.md). In short: TanStack Start v1,
React 19, TypeScript, Tailwind v4, shadcn/ui, LangChain + LangGraph,
Gemini (Lovable AI Gateway), Sarvam AI, Google Maps Platform, Apify,
Lovable Cloud (Supabase Postgres + pgvector + Auth), Telegram Bot API.

## 7. Setup instructions

Full guide: [docs/setup.md](docs/setup.md).

```sh
git clone <this-repository-url>
cd <repository-name>
bun install          # or: npm install
cp .env.example .env # fill in your own keys
bun run dev          # http://localhost:8080
```

Apply database migrations from `supabase/migrations/` to your Postgres/Supabase
project before first run.

## 8. Environment variables

All variables are documented in [`.env.example`](.env.example). No real keys are
committed to this repository.

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY` / `VITE_SUPABASE_PROJECT_ID` | Browser database/auth client |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Server-side database access (service role is server-only) |
| `LOVABLE_API_KEY` | Gemini chat, embeddings, fallback speech via Lovable AI Gateway |
| `SARVAM_API_KEY` | Indic speech-to-text and text-to-speech |
| `GOOGLE_MAPS_API_KEY` | Places lookup for nearby e-Sevai Maiyam / CSC centres |
| `APIFY_API_KEY`, `APIFY_MYSCHEME_ACTOR_ID` | Official scheme page discovery and scraping |
| `TELEGRAM_API_KEY` | Telegram bot delivery |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp Cloud API delivery |
| `TWILIO_API_KEY`, `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM` | Optional SMS / WhatsApp fallback |
| `SCHEME_MAINTENANCE_TOKEN` | Protects admin ingestion/enrichment endpoints |

## 9. Demo workflow

See [docs/demo.md](docs/demo.md) for the step-by-step script.


## 10. Live demo

[GenIndian AI Live Demo](https://genindianai.lovable.app)

## Documentation

- [Architecture](docs/architecture.md)
- [Workflow](docs/workflow.md)
- [Tech stack](docs/tech-stack.md)
- [RAG pipeline](docs/rag.md)
- [Agents](docs/agents.md)
- [Setup](docs/setup.md)
- [Demo](docs/demo.md)
- [Privacy](docs/privacy.md)
