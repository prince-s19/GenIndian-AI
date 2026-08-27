# Workflow

## Citizen workflow

1. **Choose language** on the landing page. The choice is sticky and locks the
   whole UI plus every generated answer.
2. **Sign in** (`/auth`).
3. **Fill the profile once** (`/profile`): age, gender, state, occupation,
   income, education, category. Saved details seed every future chat.
4. **Ask** on `/assist` by voice or text — e.g. "first graduate scholarship".
5. **Watch progress**: "Searching saved schemes…" → "Fetching the latest scheme
   pages…" → "Almost ready…".
6. **Get the answer** in the standard template: what it gives, who is eligible,
   documents, how to apply, nearby help.
7. **Listen** to the spoken reply, then the ~2-minute audio guide.
8. **Receive on Telegram**, automatically, exactly three messages:
   1. scheme overview + required documents
   2. the audio podcast
   3. nearby e-Sevai Maiyam / CSC Google Maps links
9. **Revisit** any chat from `/history`; opening `/assist` directly always
   starts a fresh conversation.

## Telegram linking

Each user links once: the app shows a 6-character code, the user sends
`/start <code>` to the bot, and the webhook (`/api/public/telegram/webhook`)
stores that user's chat id. Delivery is per-user and idempotent — retries only
fill in missing parts, never resend.

## Maintenance workflow (operators)

1. Import the curated seed catalogue.
2. Run official-source enrichment (Apify) in batches.
3. Validate + dedupe + mark verified only from `gov.in` / `nic.in` domains.
4. Re-embed changed records.

All maintenance actions go through `/api/public/admin/scheme-enrichment`,
protected by `SCHEME_MAINTENANCE_TOKEN`. Bulk scraping never runs during a
user conversation.