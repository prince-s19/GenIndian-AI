import { resolveEmbeddingProvider } from "./embeddings.server";
import { resolveLLMProvider } from "./llm.server";
import { resolveMapsProvider } from "./maps.server";
import { resolveSttProvider, resolveTtsProvider } from "./speech.server";
import { resolveWhatsAppProvider } from "./whatsapp.server";
import { isApifyConfigured } from "@/lib/ingestion/sources";
import type { ProviderCapabilities } from "./types";

/** Which real integrations are live right now — surfaced in the UI as honest status. */
export function describeCapabilities(): ProviderCapabilities {
  const stt = resolveSttProvider().name;
  const tts = resolveTtsProvider().name;
  const llm = resolveLLMProvider().name;
  const embeddings = resolveEmbeddingProvider().name;
  const maps = resolveMapsProvider().name;
  const whatsapp = resolveWhatsAppProvider().name;
  const schemeSource = isApifyConfigured() ? "apify" : "seed";
  return {
    stt,
    tts,
    llm,
    embeddings,
    maps,
    whatsapp,
    schemeSource,
    demoMode: llm === "mock" || stt === "mock",
  };
}