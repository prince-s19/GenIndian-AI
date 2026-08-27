import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { LanguageCode } from "@/config/languages";
import { resolveSttProvider, resolveTtsProvider, synthesizeSpeech } from "@/lib/providers/speech.server";
import { resolveLLMProvider } from "@/lib/providers/llm.server";
import { runAssistantTurn } from "./graph.server";
import { SCHEME_TEMPLATE_VERSION } from "./scheme-template";
import { mergeProfile, type CitizenProfile, type ConversationTurn } from "./profile";
import type { AssistantTurnResponse, SchemeCard } from "@/lib/assistant.functions";

type Client = SupabaseClient<Database>;

// Replies are synthesized in parallel chunks, so the whole answer is spoken
// without being cut off mid-sentence. The cap only guards runaway replies.
const REPLY_AUDIO_LIMIT = 900;

interface GraphState {
  profile?: CitizenProfile;
  history?: ConversationTurn[];
}

const SOCIAL_CATEGORIES = ["SC", "ST", "OBC", "General", "EWS", "Minority"] as const;

/** Turns the citizen's saved profile row into the shape the agents use. */
async function loadSavedProfile(supabase: Client, userId: string): Promise<CitizenProfile> {
  const { data } = await supabase
    .from("profiles")
    .select("age, gender, occupation, annual_income, state, district, social_category, family_size")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return {};
  const gender = (data.gender ?? "").toLowerCase();
  const category = SOCIAL_CATEGORIES.find(
    (value) => value.toLowerCase() === (data.social_category ?? "").toLowerCase(),
  );
  const profile: CitizenProfile = {};
  if (typeof data.age === "number") profile.age = data.age;
  if (gender === "male" || gender === "female" || gender === "other") profile.gender = gender;
  if (data.occupation) profile.occupation = data.occupation;
  if (typeof data.annual_income === "number") profile.annualIncome = data.annual_income;
  if (data.state) profile.state = data.state;
  if (data.district) profile.district = data.district;
  if (category) profile.socialCategory = category;
  if (typeof data.family_size === "number") profile.householdSize = data.family_size;
  return profile;
}

/** Writes back anything new we learned, so it is never asked again. */
async function saveLearnedProfile(
  supabase: Client,
  userId: string,
  saved: CitizenProfile,
  learned: CitizenProfile,
): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (learned.age !== undefined && saved.age === undefined) patch['age'] = learned.age;
  if (learned.gender && !saved.gender) patch['gender'] = learned.gender;
  if (learned.occupation && !saved.occupation) patch['occupation'] = learned.occupation;
  if (learned.annualIncome !== undefined && saved.annualIncome === undefined)
    patch['annual_income'] = learned.annualIncome;
  if (learned.state && !saved.state) patch['state'] = learned.state;
  if (learned.district && !saved.district) patch['district'] = learned.district;
  if (learned.socialCategory && !saved.socialCategory)
    patch['social_category'] = learned.socialCategory;
  if (learned.householdSize !== undefined && saved.householdSize === undefined)
    patch['family_size'] = learned.householdSize;
  if (Object.keys(patch).length === 0) return;
  await supabase.from("profiles").update(patch as never).eq("id", userId);
}

async function loadConversation(
  supabase: Client,
  userId: string,
  conversationId: string | null,
  language: LanguageCode,
): Promise<{ id: string; state: GraphState }> {
  const saved = await loadSavedProfile(supabase, userId);
  if (conversationId) {
    const { data } = await supabase
      .from("conversations")
      .select("id, graph_state")
      .eq("id", conversationId)
      .maybeSingle();
    if (data) {
      const state = (data.graph_state ?? {}) as GraphState;
      // Saved details are the base, so a returning citizen is never re-asked.
      return { id: data.id, state: { ...state, profile: mergeProfile(saved, state.profile ?? {}) } };
    }
  }
  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: userId, language, graph_state: { profile: saved } as never })
    .select("id, graph_state")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not start a conversation");
  return { id: data.id, state: { profile: saved } };
}

export async function handleTurn(options: {
  supabase: Client;
  userId: string;
  audio: Blob | null;
  text: string;
  language: LanguageCode;
  conversationId: string | null;
  speak: boolean;
}): Promise<AssistantTurnResponse> {
  const stt = resolveSttProvider();
  const tts = resolveTtsProvider();
  const llm = resolveLLMProvider();

  let transcript = options.text.trim();
  // Strict language: the citizen's chosen language decides the answer and the
  // voice, even when speech recognition guesses a different tongue.
  const language = options.language;

  // Transcription and conversation lookup do not depend on each other.
  const conversationPromise = loadConversation(
    options.supabase,
    options.userId,
    options.conversationId,
    options.language,
  );

  if (!transcript && options.audio) {
    const result = await stt.transcribe(options.audio, options.language);
    transcript = result.text;
  }
  if (!transcript) {
    // Silence is normal in hands-free mode — return an empty turn instead of
    // throwing, so the page keeps listening rather than crashing.
    const existing = await conversationPromise.catch(() => null);
    return {
      conversationId: existing?.id ?? options.conversationId ?? "",
      transcript: "",
      language,
      reply: "",
      replyAudioBase64: null,
      replyAudioMimeType: null,
      stage: "gathering",
      followUpField: null,
      profile: existing?.state.profile ?? {},
      completeness: 0,
      schemes: [],
      summary: "",
      providers: { stt: stt.name, llm: llm.name, tts: tts.name },
      liveScrape: { scrapeAttempted: false, scraped: 0 },
    };
  }

  const { id: conversationId, state } = await conversationPromise;
  const history = state.history ?? [];

  // Logging must not delay the answer — it settles alongside the model call.
  const writes: PromiseLike<unknown>[] = [
    options.supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: options.userId,
      role: "user",
      content: transcript,
      language,
    }),
  ];

  const turn = await runAssistantTurn({
    utterance: transcript,
    language,
    history,
    profile: state.profile ?? {},
  });

  const updatedHistory: ConversationTurn[] = [
    ...history,
    { role: "user" as const, content: transcript, language },
    { role: "assistant" as const, content: turn.reply, language },
  ].slice(-16);

  // Remember anything new about the citizen for their next visit.
  writes.push(
    saveLearnedProfile(options.supabase, options.userId, state.profile ?? {}, turn.profile),
  );

  writes.push(
    options.supabase
      .from("conversations")
      .update({
      language,
      graph_state: { profile: turn.profile, history: updatedHistory } as never,
      status: turn.stage === "results" ? "matched" : "active",
      template_version: SCHEME_TEMPLATE_VERSION,
      title: (state.profile?.needs?.[0] ?? turn.profile.needs?.[0] ?? transcript).slice(0, 80),
      })
      .eq("id", conversationId),
  );

  writes.push(
    options.supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: options.userId,
      role: "assistant",
      content: turn.reply,
      language,
      metadata: {
        stage: turn.stage,
        followUpField: turn.followUpField,
        templateVersion: SCHEME_TEMPLATE_VERSION,
        summary: turn.summary || null,
      } as never,
    }),
  );

  const schemes: SchemeCard[] = turn.assessments.map((entry, index) => ({
    id: entry.scheme.id,
    name: entry.scheme.name,
    verdict: entry.verdict,
    score: entry.score,
    benefits: entry.scheme.benefits ?? "UNKNOWN",
    documents: entry.scheme.documents,
    applicationProcess: entry.scheme.application_process ?? "UNKNOWN",
    applicationUrl: entry.scheme.application_url,
    sourceUrl: entry.scheme.source_url,
    ministry: entry.scheme.ministry ?? "UNKNOWN",
    category: entry.scheme.category ?? "UNKNOWN",
    reasons: entry.rules.map((rule) => ({
      rule: rule.rule,
      status: rule.status,
      detail: rule.detail,
    })),
    missingFields: entry.missingFields,
  }));

  if (turn.stage === "results" && schemes.length > 0) {
    writes.push(
      (async () => {
        await options.supabase
          .from("scheme_results")
          .delete()
          .eq("conversation_id", conversationId);
        await options.supabase.from("scheme_results").insert(
      turn.assessments.map((entry, index) => ({
        user_id: options.userId,
        conversation_id: conversationId,
        scheme_id: entry.scheme.id,
        scheme_slug: entry.scheme.slug,
        eligibility_status: entry.verdict,
        rank: index + 1,
        template_version: SCHEME_TEMPLATE_VERSION,
        explanation: entry.rules.map((rule) => rule.detail).join(" | "),
        matched_criteria: entry.rules.filter((rule) => rule.status === "pass") as never,
        unmet_criteria: entry.rules.filter((rule) => rule.status === "fail") as never,
        unknown_criteria: entry.rules.filter((rule) => rule.status === "unknown") as never,
      })),
        );
      })(),
    );
  }

  let replyAudioBase64: string | null = null;
  let replyAudioMimeType: string | null = null;
  // Speak and persist at the same time so the citizen hears the answer sooner.
  const [spoken] = await Promise.all([
    options.speak && turn.reply
      ? synthesizeSpeech(turn.reply.slice(0, REPLY_AUDIO_LIMIT), language, tts).catch(
          (error: unknown) => {
            console.error("[turn] reply synthesis failed", error);
            return null;
          },
        )
      : Promise.resolve(null),
    Promise.all(writes).catch((error: unknown) => {
      console.error("[turn] persistence failed", error);
      return null;
    }),
  ]);
  if (spoken) {
    replyAudioBase64 = spoken.audioBase64;
    replyAudioMimeType = spoken.mimeType;
  }

  return {
    conversationId,
    transcript,
    language,
    reply: turn.reply,
    replyAudioBase64,
    replyAudioMimeType,
    stage: turn.stage,
    followUpField: turn.followUpField,
    profile: turn.profile,
    completeness: turn.completeness,
    schemes,
    summary: turn.summary,
    providers: { stt: stt.name, llm: llm.name, tts: tts.name },
    liveScrape: turn.liveScrape,
  };
}