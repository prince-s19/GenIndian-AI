import type { LanguageCode } from "@/config/languages";
import { getLanguage } from "@/config/languages";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveLLMProvider } from "@/lib/providers/llm.server";
import { chunkForTts, joinAudioParts, resolveTtsProvider } from "@/lib/providers/speech.server";
import { contentHash } from "@/lib/ingestion/normalize";
import type { EligibilityAssessment } from "./eligibility";
import type { CitizenProfile } from "./profile";
import { SCHEME_TEMPLATE_VERSION } from "./scheme-template";

const BUCKET = "audio-guides";

export interface AudioGuideResult {
  script: string;
  storagePath: string;
  signedUrl: string | null;
  mimeType: string;
  scriptHash: string;
  cached: boolean;
  provider: string;
  templateVersion: string;
}

/** Writes a 2+ minute spoken guide covering every matched scheme end to end. */
export async function buildGuideScript(
  assessments: EligibilityAssessment[],
  profile: CitizenProfile,
  language: LanguageCode,
): Promise<string> {
  const languageName = getLanguage(language).englishLabel;
  const facts = assessments
    .map((entry, index) =>
      [
        `Scheme ${index + 1}: ${entry.scheme.name}`,
        `Eligibility verdict: ${entry.verdict}`,
        `Benefit: ${entry.scheme.benefits ?? "UNKNOWN"}`,
        `Who it is for: ${entry.scheme.eligibility_text ?? "UNKNOWN"}`,
        `Documents needed: ${entry.scheme.documents.join(", ") || "UNKNOWN"}`,
        `How to apply: ${entry.scheme.application_process ?? "UNKNOWN"}`,
        `Rule checks: ${entry.rules.map((rule) => `${rule.rule} ${rule.status} (${rule.detail})`).join("; ") || "no specific rules published"}`,
        `Still needed from citizen: ${entry.missingFields.join(", ") || "nothing"}`,
      ].join("\n"),
    )
    .join("\n\n");

  const llm = resolveLLMProvider();
  const script = await llm.complete([
    {
      role: "system",
      content: [
        `You write a spoken audio guide for an Indian citizen who cannot read well.`,
        `Write ONLY in ${languageName}, in plain spoken words, no headings, no bullet symbols, no English jargon.`,
        `The guide MUST take about two minutes to speak aloud — write 320 to 380 words. Do not stop early.`,
        `Always follow this exact order, for every scheme, without headings: a warm greeting; the scheme name;`,
        `what this scheme gives; who can get it and whether this citizen qualifies and why; the papers to keep ready;`,
        `the exact steps to apply; and finally where to get help nearby.`,
        `End by saying they can visit the nearest CSC or e-Sevai Maiyam centre and that this guide and the centre map links were also sent to them.`,
        `Never invent facts. When a detail is UNKNOWN, say plainly that this detail is not published and they should ask at the service centre.`,
      ].join(" "),
    },
    {
      role: "user",
      content: `Citizen profile: ${JSON.stringify(profile)}\n\nSchemes:\n${facts}`,
    },
  ], { maxTokens: 1400, temperature: 0.4, timeoutMs: 45000 });

  let text = script.trim();
  // ~300 words is roughly two spoken minutes. Models often stop early, so keep
  // asking for the missing part (up to three tries) until the guide is full length.
  for (let attempt = 0; attempt < 3 && countWords(text) < 300; attempt += 1) {
    const continuation = await llm.complete(
      [
        {
          role: "system",
          content: `Continue this spoken audio guide in ${languageName} only. Add the missing details (papers to carry, exact steps to apply, deadlines, where to get help, what to do if refused) so the full guide speaks for about two minutes. Do not repeat what was already said, do not add headings, and do not say you are continuing.`,
        },
        { role: "user", content: `Guide so far:\n${text}\n\nScheme facts:\n${facts}` },
      ],
      { maxTokens: 1000, temperature: 0.4, timeoutMs: 45000 },
    ).catch(() => "");
    if (!continuation.trim()) break;
    text = `${text} ${continuation.trim()}`;
  }

  return text;
}

function countWords(value: string): number {
  return (value.match(/\S+/g) ?? []).length;
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Synthesizes the script in TTS-safe chunks, caches by script hash, stores privately. */
export async function renderAudioGuide(options: {
  script: string;
  language: LanguageCode;
  userId: string;
  conversationId: string;
}): Promise<AudioGuideResult> {
  // The template version is part of the cache key so a formatting change never
  // replays audio rendered with an older template.
  const scriptHash = contentHash(
    `${SCHEME_TEMPLATE_VERSION}:${options.language}:${options.script}`,
  );

  const { data: cached } = await supabaseAdmin
    .from("audio_guides")
    .select("id, storage_path, script")
    .eq("script_hash", scriptHash)
    .eq("user_id", options.userId)
    .maybeSingle();

  if (cached?.storage_path) {
    const { data: signed } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(cached.storage_path, 60 * 60 * 24);
    return {
      script: cached.script,
      storagePath: cached.storage_path,
      signedUrl: signed?.signedUrl ?? null,
      mimeType: cached.storage_path.endsWith(".mp3") ? "audio/mpeg" : "audio/wav",
      scriptHash,
      cached: true,
      provider: "cache",
      templateVersion: SCHEME_TEMPLATE_VERSION,
    };
  }

  const tts = resolveTtsProvider();
  const chunks = chunkForTts(options.script);
  // Every chunk is synthesized at once; one failure would silently shorten the
  // guide, so a rejection fails the whole render instead of producing a stub.
  const results = await Promise.all(
    chunks.map((chunk) => tts.synthesize(chunk, options.language)),
  );
  const mimeType = results[0]?.mimeType ?? "audio/wav";
  const parts = results.map((result) => decodeBase64(result.audioBase64));
  const audio = parts.length === 0 ? new Uint8Array() : joinAudioParts(parts, mimeType);

  const extension = mimeType === "audio/mpeg" ? "mp3" : "wav";
  const storagePath = `${options.userId}/${scriptHash}.${extension}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(storagePath, audio, { contentType: mimeType, upsert: true });
  if (uploadError) throw new Error(`Failed to store audio guide: ${uploadError.message}`);

  await supabaseAdmin.from("audio_guides").insert({
    user_id: options.userId,
    conversation_id: options.conversationId,
    language: options.language,
    script: options.script,
    script_hash: scriptHash,
    storage_path: storagePath,
    status: "ready",
    template_version: SCHEME_TEMPLATE_VERSION,
    duration_seconds: Math.round(options.script.length / 14),
  });

  const { data: signed } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, 60 * 60 * 24);

  return {
    script: options.script,
    storagePath,
    signedUrl: signed?.signedUrl ?? null,
    mimeType,
    scriptHash,
    cached: false,
    provider: tts.name,
    templateVersion: SCHEME_TEMPLATE_VERSION,
  };
}