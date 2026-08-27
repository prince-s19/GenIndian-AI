# RAG pipeline

## Principle

Gemini **explains retrieved evidence**; it never invents scheme facts. A scheme
becomes authoritative evidence only after it has a verified official source
(`gov.in` / `nic.in`, MyScheme preferred).

## Offline ingestion

1. **Seed** — a curated detailed-scheme CSV (`src/data/seed-schemes-detailed.csv`)
   is imported via `src/lib/ingestion/import-seed.server.ts`.
2. **Discover** — `discover.server.ts` finds the official page for each scheme by
   searching, through Apify, restricted to official government domains. URLs are
   never guessed.
3. **Scrape** — `targeted.server.ts` / `run-ingestion.server.ts` run the Apify
   website-content crawler through an India residential proxy (government portals
   reject foreign traffic).
4. **Normalise** — `normalize.ts` maps raw pages into a common record: description,
   benefits, eligibility text, age/income/gender/occupation/education/state
   criteria, documents, application process and URL, ministry, category, source URL.
5. **Validate & dedupe** — records without any rules text are dropped;
   `dedupeSchemes` merges duplicates without weakening existing verified facts.
6. **Verify** — `is_verified` is set only for official-domain sources.
7. **Embed** — verified records are embedded and stored in pgvector.

## Query time

`src/lib/agents/retrieval.server.ts`:

1. Embed the citizen's question, run `match_schemes` (pgvector cosine search),
   optionally filtered by state.
2. Add title-match hits so a scheme named literally by the user always surfaces.
3. Re-rank with `rankByAsk` (similarity + 0.45 × name overlap).
4. Keyword `ILIKE` fallback, then verified-only fallback, if vectors are unavailable.
5. **Only if the result is weak** (fewer than 3 hits, or best score < 0.62) does it
   run a *targeted* scrape of at most ~6 matching pages for that one question,
   skipping anything stored within the last 30 days, then re-query.

This is why the catalogue grows towards full coverage one real question at a time
instead of bulk-crawling 4,700+ schemes.

## Guardrails

- Retrieval filters on `is_verified = true`.
- Per-worker attempt cache (30 min TTL) prevents repeat scrapes of the same ask.
- Every scrape failure degrades gracefully to "nothing new was added".
- A `RetrievalTrace` is surfaced to the UI as live progress.