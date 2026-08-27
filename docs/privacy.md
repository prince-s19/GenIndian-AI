# Privacy

## What is collected

| Data | Why | Where |
| --- | --- | --- |
| Account identity (email / phone) | Sign-in | Auth provider (Lovable Cloud) |
| Profile details — age, gender, state, occupation, income band, education, social category | Eligibility matching, so questions are not repeated | `profiles` table |
| Conversations, messages, scheme results | History and resume | Postgres, owner-scoped |
| Generated audio guides | Replay from history | Storage, owner-scoped |
| Telegram chat id (only if the user links it) | Delivering the three report messages | `profiles` table |
| One-time codes (OTP, Telegram link) | Verification | Backend-only tables |

## How it is protected

- Row Level Security on every user-facing table; policies scope reads and writes
  to `auth.uid()`.
- OTP and ingestion-run tables are service-role only — no client access at all.
- The service-role key and database password are server-side only and never sent
  to the browser, logged, or returned by an API.
- Leaked-password protection (HIBP) is enabled on sign-up and password change.
- Public API routes under `/api/public/*` verify their caller (signature or
  maintenance token) before doing any work.
- No API keys, secrets or credentials are committed to this repository;
  `.env` is git-ignored and only `.env.example` is published.

## Voice data

Recorded audio is sent to the speech provider (Sarvam AI, or the Lovable AI
Gateway fallback) purely to produce a transcript, and to the TTS provider to
produce speech. The app stores the transcript and the generated guide, not the
raw microphone recording.

## Third parties

Lovable Cloud (database, auth, storage), Lovable AI Gateway (Gemini, embeddings),
Sarvam AI (STT/TTS), Google Maps Platform (Places), Apify (public government
page scraping — no personal data is sent), Telegram / WhatsApp / Twilio
(delivery, only for users who opt in by linking a chat or number).

## User control

- Profile details can be edited or cleared at `/profile`.
- Telegram delivery stops as soon as the linked chat is removed.
- Account and associated rows can be deleted on request; owner-scoped rows
  cascade with the account.

## Disclaimer

Eligibility results are generated from published government scheme rules and are
informational only. They are not an official decision, and applications are
always subject to verification by the relevant department.