import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from "@/config/languages";
import type { CitizenProfile, ProfileField } from "@/lib/agents/profile";
import type { EligibilityAssessment } from "@/lib/agents/eligibility";

export interface SchemeCard {
  id: string;
  name: string;
  verdict: EligibilityAssessment["verdict"];
  score: number;
  benefits: string;
  documents: string[];
  applicationProcess: string;
  applicationUrl: string | null;
  sourceUrl: string;
  ministry: string;
  category: string;
  reasons: { rule: string; status: string; detail: string }[];
  missingFields: string[];
}

export interface AssistantTurnResponse {
  conversationId: string;
  transcript: string;
  language: LanguageCode;
  reply: string;
  replyAudioBase64: string | null;
  replyAudioMimeType: string | null;
  stage: "gathering" | "results";
  followUpField: ProfileField | null;
  profile: CitizenProfile;
  completeness: number;
  schemes: SchemeCard[];
  summary: string;
  providers: { stt: string; llm: string; tts: string };
  /** Whether Apify ran for this question, and how many fresh pages it stored. */
  liveScrape: { scrapeAttempted: boolean; scraped: number };
}

/** Speech in -> transcript + agent turn + spoken reply out. */
export const processVoiceTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Expected form data");
    return input;
  })
  .handler(async ({ data, context }): Promise<AssistantTurnResponse> => {
    const { handleTurn } = await import("@/lib/agents/turn.server");
    const audio = data.get("audio");
    const text = String(data.get("text") ?? "");
    const language = z
      .string()
      .refine(isSupportedLanguage, "Unsupported language")
      .default(DEFAULT_LANGUAGE)
      .parse(String(data.get("language") ?? DEFAULT_LANGUAGE)) as LanguageCode;
    const conversationId = data.get("conversationId") ? String(data.get("conversationId")) : null;
    const speak = String(data.get("speak") ?? "true") === "true";

    return handleTurn({
      supabase: context.supabase,
      userId: context.userId,
      audio: audio instanceof Blob ? audio : null,
      text,
      language,
      conversationId,
      speak,
    });
  });

/** Loads an existing conversation so the citizen can resume where they stopped. */
export const getConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { loadConversationSnapshot } = await import("@/lib/conversation-resume.server");
    return loadConversationSnapshot(context.supabase, context.userId, data.conversationId);
  });

/** Reports which real integrations are live, so the UI never lies about demo mode. */
export const listConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listConversationSummaries } = await import("@/lib/conversation-resume.server");
    return listConversationSummaries(context.supabase, context.userId);
  });

/** Reports which real integrations are live, so the UI never lies about demo mode. */
export const getSystemStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { describeCapabilities } = await import("@/lib/providers/capabilities.server");
  const { countSchemes } = await import("@/lib/agents/retrieval.server");
  return { capabilities: describeCapabilities(), schemeCount: await countSchemes() };
});

/** Speaks a short UI line (e.g. the opening greeting) in the chosen language. */
export const speakLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string; language: string }) =>
    z.object({
      text: z.string().min(1).max(400),
      language: z.string().refine(isSupportedLanguage).default(DEFAULT_LANGUAGE),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const { resolveTtsProvider } = await import("@/lib/providers/speech.server");
    try {
      const audio = await resolveTtsProvider().synthesize(data.text, data.language as LanguageCode);
      return { audioBase64: audio.audioBase64, mimeType: audio.mimeType };
    } catch {
      return { audioBase64: null, mimeType: null };
    }
  });