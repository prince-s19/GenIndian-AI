# Agents

The conversation is orchestrated with LangGraph (`src/lib/agents/graph.server.ts`).
A turn moves through these nodes:

## 1. Profile merge (`profile.ts`)
Loads the citizen's saved profile so known details are never re-asked, and writes
back anything newly learned in the conversation.

## 2. Retrieval (`retrieval.server.ts`)
RAG over verified schemes, with the on-demand targeted scrape fallback
(see [rag.md](rag.md)).

## 3. Eligibility (`eligibility.ts`)
A deterministic engine over published rules: age, income, gender, occupation,
education, state, social category. It returns eligible / not eligible / unknown
per rule, and reports **which fields are still missing**.

## 4. Dynamic questioning
If one scheme clearly leads, the assistant asks only for the fields that this
scheme's own rules require — not a generic profile interrogation. When the user
names a specific scheme, the assistant answers about that scheme only: benefit,
eligibility, first step, no extra chatter.

## 5. Explanation (Gemini, `providers/llm.server.ts`)
Gemini renders the retrieved evidence into the fixed template
(`scheme-template.ts`), in the selected language. The template version
(`scheme-template@1`) is persisted on the conversation, scheme results, message
metadata and audio guide so past answers can be reproduced exactly.

## 6. Reply validation (`reply-validator.ts`)
Strips section labels, markdown, decoration and truncated trailing fragments from
the spoken text; falls back to a natural sentence if nothing valid remains.

## 7. Speech (`providers/speech.server.ts`)
Sarvam TTS synthesises the reply in parallel chunks (no truncation), with a
Lovable AI voice fallback when Sarvam credits are unavailable. Playback never
overlaps: a new reply or podcast stops the previous audio.

## 8. Audio guide (`audio-guide.server.ts`)
Builds a ~2-minute (~300+ word) script following the same section template,
tops it up until it reaches full length, and renders all chunks in parallel.

## 9. Delivery (`telegram.functions.ts`, `providers/maps.server.ts`)
Google Places supplies nearby e-Sevai Maiyam / CSC centres. Telegram delivery is
guarded per chat in the database: three messages, strictly ordered, retries only
fill in missing parts.

## MCP tools (`src/lib/mcp`)
The project also exposes an MCP server with `search_schemes`,
`check_eligibility`, `list_my_conversations` and `get_conversation_results`,
authenticated with OAuth against the project's auth issuer.