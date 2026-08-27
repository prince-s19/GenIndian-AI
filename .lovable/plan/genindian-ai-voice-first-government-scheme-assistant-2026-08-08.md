# GenIndian AI — voice-first government scheme assistant

Voice-first multilingual assistant: the citizen speaks, the system understands, asks only what's missing, matches verified schemes, explains eligibility, generates a 2+ minute native-language audio guide, finds the nearest service centre, and delivers everything over WhatsApp.

## Connection discovery result

I inspected the workspace connections, built-in services and secrets before designing anything.

| Service | Existing Lovable connection | Used | Manual key required |
|---|---|---|---|
| Database / Auth / Storage / RLS | Lovable Cloud (enabled, already connected) | Yes | No |
| Gemini — the AI brain (conversation, extraction, ranking, explanation, script) | Lovable AI Gateway serves the `google/gemini-*` models, no separate Gemini account needed | Yes, as the primary brain | No — `GEMINI_API_KEY` optional and preferred when present |
| Embeddings for scheme RAG | Lovable AI Gateway embeddings | Yes | No |
| Speech-to-text | Lovable AI Gateway STT — used as the automatic fallback | Yes | No |
| Text-to-speech | Lovable AI Gateway TTS — used as the automatic fallback | Yes | No |
| Sarvam Saaras v3 / Bulbul v3 (preferred Indic voice) | None available | If key provided | `SARVAM_API_KEY` (optional) |
| Google Maps / Places | Google Maps Platform connection (managed by Lovable) | Yes — I link it | No |
| MyScheme scheme scraping | Apify — a gateway connector exists in Lovable's catalog, but **no Apify connection exists in this workspace yet**; I'll open the connect card so you can add one | Yes, for data ingestion only | Your Apify API token, entered in the connect card |
| WhatsApp (Meta Cloud API) | None available | If keys provided | Meta WhatsApp keys (optional) |
| Phone OTP SMS | Cloud phone auth needs an SMS provider configured | If configured | SMS provider (optional) |

So Firebase is dropped entirely — Lovable Cloud provides auth, Postgres, storage and row-level security natively. **The complete voice workflow runs with zero manual keys**, because the built-in AI gateway covers LLM, embeddings, speech-to-text and text-to-speech. Sarvam, WhatsApp and real SMS OTP are optional upgrades that switch on automatically the moment their credentials exist.

## Provider abstractions (kept exactly as specified)

`SpeechToTextProvider`, `TextToSpeechProvider`, `LLMProvider`, `SchemeRetriever`, `MapsProvider`, `WhatsAppProvider` — each with an ordered resolver so nothing is coupled to one vendor:

```text
LLMProvider           → Gemini (direct key, else Gemini through the gateway) → Lovable AI → Mock
SpeechToTextProvider  → Sarvam Saaras v3 (saaras:v3) → LovableGatewaySTT → Mock
TextToSpeechProvider  → Sarvam Bulbul v3 (bulbul:v3) → LovableGatewayTTS → Mock
MapsProvider          → GoogleMaps(connection) → Mock
WhatsAppProvider      → MetaWhatsApp → Disabled/Mock (app keeps working)
SchemeRetriever       → CloudVectorRetriever → KeywordRetriever
```

## What gets built

**Screens** — Landing, Login (phone/demo), OTP, Location permission, Voice Home (giant mic + animated orb), Conversation, Scheme Result, Audio Guide, My Guides, Profile, Settings, with a DEMO MODE banner when any provider is mocked.

**Voice pipeline** — push-to-talk recording → server endpoint → STT → language detection → LangGraph → response → TTS → playback. Mic states: idle / listening / understanding / speaking / error with an animated orb and plain-language errors.

**Language layer** — one `SUPPORTED_LANGUAGES` config (Tamil ta-IN, Hindi hi-IN, Telugu te-IN) driving STT, TTS, UI strings and WhatsApp text; a new language is a config entry.

**LangGraph multi-agent workflow** — a real StateGraph following the supplied diagram: voice → language → intent → load profile → requirement extraction → missing-info check → (generate one short question → Sarvam TTS → wait → resume the same thread) or (scheme retrieval → deterministic eligibility → Gemini ranking → summary → audio guide → location → save → WhatsApp → end). Eleven agents — conversation, language, profile, requirement, scheme retrieval, eligibility, ranking, summary, audio, location, whatsapp — using LangChain structured JSON output on Gemini; graph state per thread, permanent data in the database. No autonomous loops; orchestration stays deterministic.

**Profile** — extracted automatically from speech, saved permanently, never re-asked, conflicts confirmed aloud. Only fields the candidate schemes actually need are requested, one question at a time.

**Schemes + RAG (MyScheme via Apify)** — the knowledge base is now populated by a real ingestion pipeline, not hand-written records:

```text
myscheme.gov.in → Apify crawler run → raw scheme JSON
  → clean + normalize + dedupe → schemes table (Lovable Cloud Postgres)
  → chunk + embed → scheme_embeddings (pgvector)
  → RAG retriever → LangGraph → Gemini explains/ranks only
```

- `GovernmentSchemeSource` interface with an `ApifyMyschemeSource` implementation (gateway call to `POST /acts/{actorId}/runs`, poll status, read `GET /datasets/{id}/items`) plus a `SeedFileSource` fallback so the app is never blocked when Apify is unconfigured.
- Extracted per scheme: name, description, benefits, eligibility text, age criteria, income criteria, occupation, state/location, required documents, application process, application URL, official MyScheme source URL, department/ministry, category, and retrieved-at date. Anything the page does not provide is stored as `UNKNOWN` — never inferred, never generated.
- Normalization: trimmed text, canonical state/category/occupation vocabularies, numeric age/income ranges parsed into structured columns beside the original text, document lists split into arrays, stable `source_url` slug as the dedupe key with content-hash change detection so re-runs update instead of duplicating.
- **Ingestion is never triggered by a conversation.** It runs only from an explicit admin action — a "Refresh Scheme Data" button in Settings/Admin calling a protected server function, and a matching public cron-safe endpoint — with run history (started, finished, counts inserted/updated/failed, errors) shown in the UI.
- Embeddings are generated only for new or changed schemes, over a composed text block (name + description + benefits + eligibility + category + state), stored in pgvector with a `match_schemes` similarity function and metadata filters (state, category, occupation).
- Retriever: vector similarity + metadata filter, keyword retriever as fallback. LangGraph's retrieval node calls this retriever; Gemini receives only the retrieved rows and is instructed to rank and explain them, never to add facts. Missing fields are read aloud and shown as "not specified in the official source".
- Every scheme card and audio guide cites its MyScheme URL and retrieval date; records not yet verified are labelled DEMO DATA — NOT FOR REAL APPLICATION.

**Eligibility engine** — deterministic rules (age, income, state, occupation, category) produce status + matched/unmet/unknown + evidence; the LLM only explains, always as an AI-assisted assessment.

**Audio guide** — 11-part natural script in the user's language, chunked for TTS limits, synthesized per chunk, joined, stored in Cloud storage, never truncated, cached by script hash, replayable from "My Guides".

**Location + WhatsApp** — browser GPS with explained permission and graceful denial; Places API (New) search through the Maps connection with configurable query strategies and a minimal FieldMask, ranked by distance, returning name, placeId, address, latitude, longitude, distance and googleMapsUri; nearest-centre card plus a spoken sentence about it. WhatsApp sends audio + summary + centre + map link in the user's language to the account's own verified number only — never a number typed into a box — logs delivery status, exposes a signature-verified webhook, and says so plainly when unconfigured.

**Demo mode** — mock providers behind the same interfaces, three scripted end-to-end scenarios (Tamil farmer, Hindi citizen, Telugu student) that traverse the whole workflow, identical UI, clear label, automatic switch to real providers.

**Design** — premium glassmorphism and an animated orb, but very large touch targets, minimal text, high contrast, ARIA labels, visible focus, reduced-motion support. The microphone dominates the home screen.

## Technical section

- Database tables: profiles, conversations, messages, schemes, scheme_embeddings, scheme_ingestion_runs, scheme_results, audio_guides, service_centres, delivery_logs — all with row-level security scoped to the signed-in user; schemes and embeddings read-only to users and written only by the server-side ingestion path. `pgvector` enabled with an HNSW index. Private storage bucket for audio guides with per-user folders.
- Server functions + `/api/public/whatsapp/webhook` (signature verified): transcribe, conversation start/message, profile get/patch, conversations, scheme search/evaluate, schemes ingest/refresh + ingestion status, audio generate/get, location nearby, whatsapp send, health/config.
- Structure: `components/`, `routes/`, `hooks/`, `services/`, `agents/`, `graph/`, `rag/`, `types/`, `config/`, `utils/`.
- All privileged keys server-side only; auth verified server-side; nothing trusts a client-supplied user id.
- Technical error codes mapped to one-line spoken messages; no stack traces surfaced.
- Tests with mock providers for profile extraction, language detection, graph routing, retrieval, eligibility, audio chunking, location, WhatsApp, authorization.
- Docs: `README.md`, `docs/architecture.md`, `setup.md`, `api.md`, `demo.md`, `privacy.md`, `.env.example`.

## Build order

Schema + pgvector → Maps + Apify connections → auth → voice UI → STT → language detection → LangChain/LangGraph → profile extraction → persistence → MyScheme ingestion pipeline (Apify → normalize → store → embed) → RAG retriever → eligibility → explanation → TTS → audio guide → history → Maps → WhatsApp → Refresh Scheme Data admin action → polish → tests → docs.

## One thing I need from you

There is no Apify connection in this workspace yet, so during the build I'll open the Apify connect card for you to add your Apify API token. Until it's connected, ingestion runs against a small bundled seed file and the rest of the app works unchanged — connecting Apify later fills the database with live MyScheme data through the same pipeline.
