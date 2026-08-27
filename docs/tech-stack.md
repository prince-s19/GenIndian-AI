# Tech stack

| Area | Choice |
| --- | --- |
| Framework | TanStack Start v1 (SSR + server functions) on Vite 8 |
| UI | React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), lucide-react |
| Data fetching | TanStack Query, TanStack Router loaders |
| Agents | LangChain + LangGraph (`@langchain/langgraph`, `@langchain/core`) |
| LLM | Google Gemini via the Lovable AI Gateway |
| Embeddings | Lovable AI Gateway embeddings → pgvector |
| Speech | Sarvam AI STT/TTS (Indic), Lovable AI voice fallback |
| Maps | Google Maps Platform — Places (nearby e-Sevai Maiyam / CSC) |
| Scraping | Apify (Google Search scraper + website content crawler, India proxy) |
| Database / Auth / Storage | Lovable Cloud (Supabase Postgres + pgvector + Auth + Storage, RLS) |
| Messaging | Telegram Bot API; WhatsApp Cloud API; Twilio (optional) |
| Validation | Zod |
| Tooling | ESLint, Prettier, Bun (npm-compatible) |
| MCP | `@lovable.dev/mcp-js` server exposing scheme tools |

## Runtime notes

- Server code runs in an edge/worker runtime — no `child_process`, `sharp`,
  or native addons; everything must bundle at build time.
- Browser-only libraries must be loaded after hydration.