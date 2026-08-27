# Architecture

GenIndian AI is a single TanStack Start application: the React frontend and the
server runtime ship together, with Lovable Cloud (Supabase Postgres) as the
system of record.

## Layers

### 1. Frontend (`src/routes`, `src/components`)
- `/` landing page with language selection
- `/auth` sign-in
- `/assist` the voice assistant (recording, playback, live retrieval progress)
- `/history` past conversations, resumable
- `/profile` saved citizen details reused by every chat
- `src/components/retrieval-progress.tsx`, `site-header.tsx`, shadcn/ui primitives

### 2. Server functions (`src/lib/*.functions.ts`)
Typed RPC entry points called from the browser:
- `assistant.functions.ts` — voice turn processing, conversation resume
- `profile.functions.ts`, `onboarding.functions.ts` — citizen profile
- `telegram.functions.ts`, `delivery.functions.ts` — outbound delivery
- `otp.functions.ts` — phone verification
- `admin.functions.ts` — maintenance/ingestion triggers

Server-only helpers live in `*.server.ts` files and never reach the browser bundle.

### 3. Agent layer (`src/lib/agents`)
- `graph.server.ts` — LangGraph orchestration of a turn
- `turn.server.ts` — turn entry point (STT → graph → TTS → persistence)
- `retrieval.server.ts` — RAG over verified schemes with targeted-scrape fallback
- `eligibility.ts` — deterministic rule engine
- `profile.ts` — profile slot filling
- `scheme-template.ts` — versioned response template
- `reply-validator.ts` — strips truncated/decorative fragments from spoken text
- `audio-guide.server.ts` — ~2-minute podcast script + chunked TTS

### 4. Providers (`src/lib/providers`)
Thin adapters: `llm.server.ts` (Gemini via Lovable AI Gateway),
`embeddings.server.ts`, `speech.server.ts` (Sarvam STT/TTS with gateway
fallback), `maps.server.ts` (Google Places), `telegram.server.ts`,
`whatsapp.server.ts`, `twilio.server.ts`, `gateway.server.ts`.

### 5. Ingestion (`src/lib/ingestion`)
Offline/administrative pipeline: seed import, official-page discovery,
Apify crawling, normalisation, verification, dedupe, embedding.

### 6. Data (`supabase/migrations`)
Postgres with pgvector. Row Level Security on every user-facing table;
OTP and ingestion-run tables are backend-only. Public API routes live under
`src/routes/api/public/*` and verify their caller.

## Request path (one voice turn)

```
mic → /assist → processVoiceTurn (server fn)
  → Sarvam STT (fallback: Lovable AI)
  → LangGraph: profile merge → retrieval (RAG) → eligibility → Gemini explanation
  → response template (versioned) → reply validator
  → Sarvam TTS → reply audio
  → persist conversation, messages, scheme results
  → background: audio guide + Google Places + Telegram (3 ordered messages)
```

## Boundaries

- Service-role database access is server-only; the browser uses the publishable key under RLS.
- Secrets are read inside handlers via `process.env`, never at module scope in shared files.
- No Supabase Edge Functions — all backend logic is TanStack server functions/routes.