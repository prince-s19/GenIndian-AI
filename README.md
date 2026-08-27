# GenIndian AI
### A voice-first, multilingual government-scheme assistant for low-literacy citizens of India

**Technical Project Report**

`Voice-first` · `11 Indian languages` · `LangGraph agents` · `Gemini reasoning` · `Verified-source RAG` · `Telegram delivery`

- **Live demo:** https://genindianai.lovable.app
- **Stack:** TanStack Start · React 19 · TypeScript · Postgres + pgvector · Sarvam AI · Google Maps · Apify
- **Report date:** 9 August 2026

---

## 1. Executive summary

GenIndian AI lets any Indian citizen speak one sentence in their own language — *"How do I apply for the First Graduate scholarship in Tamil Nadu?"* — and receive a complete, verified, spoken answer: which scheme fits them, whether they are eligible, which documents to carry, how to apply, a two-minute audio explainer, and the nearest e-Sevai Maiyam / CSC centre on a map. No forms, no reading, no jargon.

The system is a single deployed TanStack Start application backed by Lovable Cloud (Postgres + pgvector + Auth + Storage). A LangGraph agent graph orchestrates every turn: speech-to-text → profile merge → retrieval-augmented search over a verified scheme catalogue → deterministic eligibility evaluation → Gemini explanation → validated speech synthesis → Telegram delivery.

| Metric | Value |
|---|---|
| Schemes in catalogue | **83** |
| Officially verified | **48** |
| Embedded for RAG | **57** |
| Languages supported | **11** |
| Voice turn latency target | **~1s** |

> **Design invariant:** the LLM explains retrieved evidence, it never invents scheme facts. A scheme becomes usable evidence only after it carries a verified official source (`gov.in` / `nic.in`, MyScheme preferred), and eligibility is decided by a deterministic rule engine — not by the model.

---

## 2. Problem

- **Scale vs. reach.** India runs 4,700+ central and state welfare schemes on MyScheme alone; most eligible citizens never claim what they are entitled to.
- **Literacy barrier.** Portals are text-heavy, English-first and form-driven. A farmer, daily-wage worker or elderly pensioner cannot navigate them.
- **Language barrier.** Scheme rules are published in English or a single regional language, in legal phrasing.
- **Discovery barrier.** Citizens do not know the name of the scheme they qualify for, so keyword search fails them.
- **Trust barrier.** Generic chatbots hallucinate benefit amounts, deadlines and documents — dangerous for welfare advice.
- **Last-mile barrier.** Even with the right answer, people still need to reach a physical CSC / e-Sevai Maiyam with the right papers.

---

## 3. Solution

A hands-free assistant that behaves like a knowledgeable neighbour rather than a website.

- **Speak, do not type.** Voice activity detection with per-device noise calibration; the citizen just talks and the assistant answers.
- **Profile learned from conversation, never as a form.** Age, occupation, income, state, category are extracted from natural speech and stored, so they are never asked twice.
- **Grounded answers only.** RAG over a verified-source catalogue; a targeted Apify scrape is triggered only when the local evidence is weak for that specific question.
- **Deterministic eligibility.** Published rules are evaluated in code and reported as eligible / not eligible / unknown, with the exact missing field driving the next question.
- **Two-minute audio guide.** A podcast-style explainer synthesised in parallel chunks, so nothing is truncated.
- **Takeaway on Telegram.** Three ordered, idempotent messages: text summary + documents, audio podcast, nearest service-centre location links.

---

## 4. Feature inventory

| Feature | Implementation |
|---|---|
| Hands-free voice loop | `useVoiceRecorder.ts` — WebAudio VAD, 120 Hz high-pass filter, adaptive noise-floor calibration, ~200–280 ms silence gate, 16 kHz mono WAV capture |
| 11-language support | `config/languages.ts`, `copy.ts`, sticky `language-store.ts`; English default with a language grid on the landing page; the entire UI and the spoken reply follow the chosen language |
| Speech recognition | Sarvam Saaras STT with automatic Lovable AI (Whisper-class) fallback on 401/402/429/5xx |
| Speech synthesis | Sarvam Bulbul TTS, parallel chunked synthesis, no truncation, gateway voice fallback, non-overlapping playback |
| Conversational profile | `agents/profile.ts` slot filling + `profiles` table; onboarding at `/profile` skips fields already known |
| Scheme retrieval | pgvector cosine search (`match_schemes`), title matching, `rankByAsk` re-rank, ILIKE fallback, verified-only fallback |
| On-demand scraping | `ingestion/targeted.server.ts` — resolves official pages, scrapes ≤6 stale/missing URLs per weak query via Apify |
| Live progress UI | `RetrievalTrace` surfaced through `components/retrieval-progress.tsx` with staged, localised progress |
| Eligibility engine | `agents/eligibility.ts` — age, income, gender, occupation, education, state, social category |
| Versioned answers | `scheme-template@1` persisted on conversations, scheme results, messages and audio guides for exact reproduction |
| Audio guide | `audio-guide.server.ts` — 320–380 word script with auto-continue top-up, chunked TTS, stored in Cloud Storage |
| Service-centre locator | `providers/maps.server.ts` — Google Places `places:searchText` for e-Sevai Maiyam / CSC, with address, distance and Maps URI |
| Telegram delivery | Deep-link account linking with auto-polling; `delivery_logs.parts_sent` enforces exactly three ordered messages, retries only fill gaps |
| Authentication | Phone identity with Telegram-delivered OTP, resend + 30 s cooldown, 24-hour session grace, demo bypass for judging |
| History & resume | `/history` plus `conversation-resume.server.ts` restores transcript, language and matched schemes after refresh |
| MCP server | `src/lib/mcp` — `search_schemes`, `check_eligibility`, `list_my_conversations`, `get_conversation_results`, OAuth-protected |
| Mobile-first | Android Chrome tuning: safe-area insets, 44 px touch targets, 16 px inputs, mobile web-app meta |

---

## 5. High-level architecture

```text
┌───────────────────────────────┐    ┌───────────────────────────────┐
│  Client — React 19 /          │    │  Server functions (typed RPC) │
│  TanStack Router              │    │                                │
│                                │    │  assistant · profile ·        │
│  / landing + language grid    │    │  onboarding                   │
│  /assist voice loop           │───▶│  telegram · delivery · otp ·  │
│  (VAD, playback)               │    │  admin                        │
│  /profile · /history · /auth  │    │  api/public/* webhooks         │
│  retrieval-progress,          │    │  (verified)                   │
│  shadcn/ui                    │    │  MCP tool endpoints (OAuth)   │
└───────────────────────────────┘    └───────────────┬────────────────┘
                                                       │
                                                       ▼
                              ┌────────────────────────────────────────┐
                              │  Agent layer — LangGraph                │
                              │                                          │
                              │  turn.server → graph.server              │
                              │  retrieval · eligibility · profile       │
                              │  scheme-template · reply-validator       │
                              │  audio-guide                             │
                              └───────────────────┬──────────────────────┘
                                                   │
                                                   ▼
                    ┌───────────────────────────────────────────────────────┐
                    │  Provider adapters (server-only)                       │
                    │                                                         │
                    │  Gemini via Lovable AI Gateway — reasoning & explanation│
                    │  Sarvam STT / TTS — Indic speech (gateway fallback)     │
                    │  Gateway embeddings → pgvector                          │
                    │  Google Maps Platform — Places (CSC / e-Sevai)          │
                    │  Telegram Bot API · WhatsApp Cloud · Twilio (optional)  │
                    └───────────────────┬─────────────────────────────────────┘
                                         │
                                         ▼
              ┌───────────────────────────────────────────────────────────┐
              │  Ingestion / RAG pipeline                                   │
              │                                                              │
              │  seed CSV import → official-page discovery (Apify search)   │
              │  Apify crawler via India residential proxy                  │
              │  normalise → validate → dedupe → verify                     │
              │  embed verified content → scheme_embeddings                 │
              │  targeted top-up scrape on weak queries only                │
              └───────────────────────────┬──────────────────────────────────┘
                                           │
                                           ▼
   ┌───────────────────────────────────────────────────────────────────────────┐
   │  Lovable Cloud — Postgres + pgvector · Auth · Storage · RLS on every table │
   │                                                                             │
   │  profiles · conversations · messages · schemes · scheme_embeddings ·       │
   │  scheme_results · audio_guides · delivery_logs · service_centres ·         │
   │  user_roles · *_otps                                                       │
   └───────────────────────────────────────────────────────────────────────────┘
```

**Figure 1** — System architecture: one deployed app, four logical layers over Lovable Cloud.

---

## 6. End-to-end workflow

1. **Citizen speaks** — own language, no form
2. **VAD capture** — noise-calibrated 16 kHz
3. **Sarvam STT** — transcript + language
4. **Profile merge** — saved slots reused
5. **RAG search** — pgvector + re-rank
6. **Weak result?** — targeted Apify scrape
7. **Eligibility rules** — yes / no / unknown
8. **Next question** — only rule-required field
9. **Gemini explains** — fixed template, chosen language
10. **Validate reply** — strip labels / fragments
11. **Sarvam TTS** — spoken instantly
12. **Persist turn** — messages + results
13. **Audio guide** — ~2 min podcast
14. **Places lookup** — nearest e-Sevai Maiyam
15. **Telegram** — 3 ordered messages

*Loop: the assistant keeps listening for the next question (context and language preserved).*

**Figure 2** — A single voice turn, from spoken question to Telegram takeaway.

---

## 7. Technology stack

| Layer | Technology | Why it was chosen |
|---|---|---|
| Framework | TanStack Start v1 (SSR + typed server functions) on Vite | One deployable unit; secrets and model calls stay server-side by construction |
| UI | React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), lucide-react | Accessible primitives, fast mobile rendering, semantic design tokens |
| Data / state | TanStack Query + Router loaders | Cache-correct loading, resumable conversations |
| Agents | LangGraph + LangChain core | Explicit, inspectable state machine instead of an opaque prompt chain |
| Reasoning LLM | Google Gemini via Lovable AI Gateway | Strong multilingual Indic generation; no client-exposed key |
| Embeddings | Gateway embeddings → pgvector | Semantic scheme discovery without an external vector DB |
| Speech | Sarvam AI Saaras STT + Bulbul TTS, gateway voice fallback | Purpose-built for Indian languages, accents and code-mixing |
| Maps | Google Maps Platform — Places Text Search | Real, navigable CSC / e-Sevai Maiyam locations |
| Ingestion | Apify Google-Search scraper + website content crawler, India residential proxy | Government portals geo-block foreign traffic; URLs are discovered, never guessed |
| Data platform | Lovable Cloud — Postgres, pgvector, Auth, Storage, RLS | Managed, row-level-secure system of record |
| Messaging | Telegram Bot API (primary); WhatsApp Cloud API and Twilio adapters retained | Free, instant, works on low-end Android; adapters keep channels swappable |
| Validation / tooling | Zod, ESLint, Prettier, Bun | Runtime input safety and consistent codebase hygiene |
| Interop | MCP server (`@lovable.dev/mcp-js`), OAuth-protected | Other agents/tools can query the verified scheme catalogue |

---

## 8. AI pipeline and RAG design

```text
OFFLINE / ADMINISTRATIVE INGESTION
Seed CSV (50 curated schemes) → Discover (gov.in / nic.in only) → Apify crawl (India proxy)
   → Normalise (rules, docs, process) → Verify + dedupe (official source only) → Embed (pgvector)
   → grows the catalogue one real question at a time

QUERY TIME
Embed question + state filter → match_schemes (cosine top-k + title hits)
   → rankByAsk (sim + 0.45× name overlap) → Weak? (<3 hits / <0.62) → targeted scrape (≤6 pages)
   → Gemini (explain, never invent)
```

**Figure 3** — Verified-source RAG: bulk crawling is deliberately avoided.

### Guardrails

- Retrieval filters on `is_verified = true`; unverified rows never reach the model.
- A per-worker attempt cache (30 min TTL) and a 30-day freshness window prevent repeat scraping.
- Every scrape failure degrades gracefully to "nothing new was added" — the turn still answers from local evidence.
- The reply validator strips markdown, section labels and truncated fragments before anything is spoken.
- Answers follow a versioned template (`scheme-template@1`) persisted per record, so any past answer can be reproduced byte-for-byte.

---

## 9. Agent orchestration (LangGraph)

| Node | Module | Responsibility |
|---|---|---|
| Profile merge | `agents/profile.ts` | Loads saved slots, merges conversation state, writes back newly learned facts |
| Retrieval | `agents/retrieval.server.ts` | RAG + targeted-scrape fallback, emits `RetrievalTrace` for the UI |
| Eligibility | `agents/eligibility.ts` | Deterministic rule evaluation; returns matched / unmet / unknown criteria and missing fields |
| Dynamic questioning | `agents/graph.server.ts` | Asks only for fields the leading scheme's own rules require; a named-scheme ask skips profiling entirely |
| Explanation | `providers/llm.server.ts` + `scheme-template.ts` | Gemini renders evidence into the fixed template in the chosen language |
| Reply validation | `agents/reply-validator.ts` | Guarantees only complete, natural, speakable sentences are synthesised |
| Speech | `providers/speech.server.ts` | Parallel chunked TTS with provider fallback; playback never overlaps |
| Audio guide | `agents/audioguide.server.ts` | ~2-minute script with length top-up loop, stored and delivered |
| Delivery | `telegram.functions.ts`, `providers/maps.server.ts` | Places lookup, then three strictly ordered idempotent Telegram messages |

> **Why a graph, not a prompt chain:** welfare advice must be auditable. Each node has typed state, is independently testable, and can be replayed from the database. Eligibility and delivery ordering are pure code — the model cannot change them.

---

## 10. Database design

| Table | Purpose | Access control |
|---|---|---|
| `profiles` | Citizen details, language, Telegram link code/chat id | RLS: owner only (`auth.uid() = id`) |
| `conversations`, `messages` | Sessions, transcripts, graph state, template version | RLS: owner only |
| `schemes` | Catalogue: rules, benefits, documents, process, source URL, verification status | Public read; writes backend-only |
| `scheme_embeddings` | pgvector chunks + model version | Public read; writes backend-only |
| `scheme_results` | Per-user matches with matched/unmet/unknown criteria and rank | RLS: owner only |
| `audio_guides` | Script, hash, storage path, duration, status, template version | RLS: owner only; Storage policies for the audio bucket |
| `delivery_logs` | Telegram idempotency: `delivery_key` + `parts_sent` | RLS: owner only |
| `service_centres` | Cached Places results for CSC / e-Sevai Maiyam | Public read |
| `user_roles` + `has_role()` | Admin authorisation, separate from profiles | Read own roles; security-definer function for checks |
| `phone_otps`, `telegram_otps` | Hashed OTP codes, attempts, expiry, consumption | All privileges revoked from `anon`/`authenticated`; FORCE RLS; service role only |
| `scheme_ingestion_runs` | Ingestion telemetry | Admin read via `has_role`; writes backend-only |

**Helper routines:** `match_schemes()` (security-definer pgvector search with optional state/category filters), `has_role()`, `handle_new_user()`, and `update_updated_at_column()`. Schema evolution is tracked in `supabase/migrations`.

---

## 11. External integrations

| Integration | Usage | Failure behaviour |
|---|---|---|
| Lovable AI Gateway (Gemini) | Reasoning, explanation, re-ranking, embeddings | 8 s timeout, bounded tokens, graceful error surfaced in UI |
| Sarvam AI | Indic STT + TTS | Automatic gateway voice/transcription fallback on 401/402/429/5xx |
| Apify | Official-page discovery and content crawling via India residential proxy | Bounded retries, adaptive polling, degrade to local evidence |
| Google Maps Platform | Places text search for e-Sevai Maiyam / CSC | Answer still delivered without location block |
| Telegram Bot API | OTP delivery, three-part result delivery, deep-link account binding | Idempotent retries fill only missing parts; UI prompts unlinked users |
| WhatsApp Cloud API / Twilio | Alternate delivery adapters behind the same provider interface | Optional; disabled when credentials are absent |
| MCP (OAuth) | External agents query schemes, eligibility and conversation results | Protected-resource metadata + consent route |

---

## 12. Security and privacy

- **Row Level Security everywhere.** Every user-facing table is owner-scoped by `auth.uid()`; explicit `GRANT`s accompany each table.
- **Secret hygiene.** All provider keys are read inside server handlers only; nothing sensitive is exposed via `VITE_`, loaders or client props. The repository ships `.env.example` with blank placeholders.
- **OTP hardening.** Codes are stored hashed with attempt counters and expiry; both OTP tables are backend-only with FORCE RLS and no `anon`/`authenticated` privileges.
- **Privilege separation.** Roles live in a dedicated `user_roles` table checked through a security-definer `has_role()` — never on the profile row.
- **Leaked-password protection (HIBP)** enabled on the auth provider.
- **Public endpoints verify their caller.** `/api/public/*` routes (Telegram webhook, admin enrichment) authenticate every request; input is validated with Zod.
- **Function privileges revoked** for security-definer routines from `anon`/`authenticated` where direct execution is not required.
- **Data minimisation.** Only fields a scheme's rules actually require are collected; audio and transcripts belong to the citizen's own account and are documented in `docs/privacy.md`.

---

## 13. Performance engineering

| Lever | Effect |
|---|---|
| Tight VAD gate (200–280 ms silence) | Removes the "waiting for you to finish" pause that dominated early latency |
| Merged graph nodes + capped output tokens | Single-pass turn; short spoken reply while the full detail goes to Telegram |
| Synthesis parallel with persistence | Audio starts before database writes complete |
| Chunked parallel TTS | Full two-minute guides without truncation or serial waits |
| Gateway timeout + provider fallback | No dead air when an upstream provider is degraded |
| Scrape only on weak retrieval, with caching | Keeps the slow path rare instead of default |

---

## 14. Quality assurance

- **End-to-end browser verification** (headless Chromium) across `/`, `/assist`, `/profile`, `/history` and `/auth`: language grid, microphone/VAD initialisation, text fallback, profile pre-fill and persistence, history listing, OTP flow and session persistence.
- **Resilience tests:** silent recordings return an empty turn instead of throwing; expired sessions re-authenticate rather than 401-looping; duplicate delivery attempts do not resend completed parts.
- **Security scanning** with findings triaged and remediated (OTP table lockdown, ingestion-run policies, security-definer privileges, storage update/delete policies, HIBP).
- **Data verification:** catalogue counts audited directly against the database (83 schemes, 48 verified, 57 embedded at the time of writing).
- **Mobile QA** on Android Chrome viewport: safe areas, 44 px targets, 16 px inputs (no zoom-on-focus).

---

## 15. Deployment

- Single TanStack Start build deployed to an edge/worker runtime; frontend and server functions ship together.
- Managed Postgres + pgvector, Auth and Storage via Lovable Cloud; schema applied through `supabase/migrations`.
- Secrets injected as server environment variables — Sarvam, Google Maps, Apify, Telegram, gateway and admin tokens.
- Stable URLs for external callers (Telegram webhook, scheduled enrichment) under `/api/public/*`.
- Fresh-clone reproducible: `bun install` → copy `.env.example` → apply migrations → `bun run dev`; documented in `docs/setup.md`.

**Live demo:** https://genindianai.lovable.app

---

## 16. Limitations

- The catalogue currently holds 83 schemes (48 officially verified) rather than the full 4,700+; coverage grows on demand, one real question at a time.
- Answer quality depends on how clearly the official page publishes eligibility; unstructured rules land in the "unknown" bucket rather than being guessed.
- Speech quality varies with device microphone and ambient noise; heavy code-mixing can still mis-transcribe.
- Telegram delivery requires a one-time account link by each user; unlinked users see a prompt instead of receiving messages.
- Third-party quotas (Sarvam credits, Apify units, Places calls) bound throughput; fallbacks preserve service but change voice quality.
- OTP is in demo-bypass mode for judging convenience; production requires the strict verification path.
- Not an official government service — answers must be confirmed at the official portal or a CSC.

---

## 17. Future scope

- Full-catalogue coverage with scheduled background enrichment and freshness SLAs per scheme.
- Outbound IVR / phone-call channel so citizens without smartphones can call the assistant.
- Document assistance: camera capture of Aadhaar, income or caste certificates with on-device redaction and checklist matching.
- Application tracking: reminders, deadline alerts and status follow-ups in the citizen's language.
- Field-worker mode for ASHA / CSC operators handling many citizens per day.
- Offline-tolerant PWA for low-connectivity districts, syncing when a network returns.
- Evaluation harness: golden-question regression suite scoring retrieval precision and eligibility accuracy per release.
- Official partnership for authoritative data feeds instead of scraping.

---

## 18. Impact

Every unclaimed entitlement is money, education or healthcare that a household needed and did not get. GenIndian AI attacks the three barriers that actually block claims — literacy, language and discovery — with a single spoken sentence as the entire interface.

| Barrier | What GenIndian AI changes |
|---|---|
| Cannot read the portal | The interaction is purely spoken, in the citizen's own language, both directions |
| Does not know the scheme name | Semantic retrieval plus deterministic eligibility surfaces schemes the citizen never searched for |
| Cannot trust chatbot advice | Only verified official sources become evidence; eligibility is rule-based and auditable |
| Forgets the details afterwards | A two-minute audio guide, document checklist and centre location arrive on Telegram and stay there |
| Cannot reach the right office | Google Places pinpoints the nearest e-Sevai Maiyam / CSC with a navigable link |

The same architecture generalises to pensions, health insurance, agricultural advisories and disaster relief: swap the verified corpus, keep the voice-first grounded pipeline.

---

## 19. Product screenshots

The screens below are from the live deployment, in flow order.

| Screen | Preview |
|---|---|
| **1. Landing — language selection** | ![Landing page](https://github.com/user-attachments/assets/b3d637c3-3932-4cda-a580-4504a44a884b) |
| **2. Sign in via Telegram OTP** | ![Sign in](https://github.com/user-attachments/assets/954fcd78-70b5-478a-b0fc-75d5908a6cfa) |
| **3. Assist screen — tap and speak** | ![Assist idle](https://github.com/user-attachments/assets/051d92cb-7dce-41b5-94b3-87f2f470f109) |
| **4. "How can I help you?" prompt** | ![Assist prompt](https://github.com/user-attachments/assets/44cf3c1a-69fd-4fee-8056-885d21ea652e) |
| **5. Listening state** | ![Assist listening](https://github.com/user-attachments/assets/8b9b97a6-0168-44c0-be27-6df3411f4783) |
| **6. Grounded scheme answer + extracted profile** | ![Scheme response](https://github.com/user-attachments/assets/e8312e64-586c-4575-a0ca-e69621ee5c39) |
| **7. Telegram — documents + nearby CSC/e-Sevai Maiyam** | ![Telegram nearby centres](https://github.com/user-attachments/assets/8358566d-5c77-4b62-b705-687d19818119) |
| **8. Telegram — location card + 2-minute audio guide** | ![Telegram audio guide](https://github.com/user-attachments/assets/60ea2aac-bafc-4f71-9587-bb77c0a96491) |

---

## 20. Appendix — repository map

| Path | Contents |
|---|---|
| `src/routes` | Landing, auth, assist, profile, history, public API routes, MCP endpoints |
| `src/lib/agents` | LangGraph orchestration, retrieval, eligibility, template, validator, audio guide |
| `src/lib/providers` | Gemini, embeddings, Sarvam speech, Maps, Telegram, WhatsApp, Twilio adapters |
| `src/lib/ingestion` | Seed import, discovery, targeted scrape, normalisation, enrichment |
| `src/lib/*.functions.ts` | Typed client-callable server functions |
| `src/config` | Languages, localisation copy, sticky language store |
| `src/hooks` | `useVoiceRecorder` (VAD + calibration), `useAuth`, mobile helpers |
| `supabase/migrations` | Schema, RLS policies, grants, pgvector functions |
| `docs/` | architecture · workflow · tech-stack · rag · agents · setup · demo · privacy |

---

*GenIndian AI — technical project report. No API keys, secrets or credentials appear in this document or in the submitted repository.*
