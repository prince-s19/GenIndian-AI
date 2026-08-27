import type { LanguageCode } from "@/config/languages";
import { DEFAULT_LANGUAGE, getLanguage, normalizeLanguage } from "@/config/languages";
import { gatewayFetch, lovableApiKey } from "./gateway.server";
import type {
  SpeechToTextProvider,
  SynthesisResult,
  TextToSpeechProvider,
  TranscriptionResult,
} from "./types";

const SARVAM_BASE = "https://api.sarvam.ai";

function sarvamKey(): string | undefined {
  return process.env["SARVAM_API_KEY"] || undefined;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

async function normalizeWavUpload(audio: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const isWav =
    bytes.length >= 44 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WAVE";
  if (!isWav) {
    throw new Error("Your browser is still using the old recorder. Reload the page once, then start voice again.");
  }
  return new Blob([bytes], { type: "audio/wav" });
}

/** Sarvam Saaras v3 — the preferred Indic speech-to-text engine. */
class SarvamSttProvider implements SpeechToTextProvider {
  readonly name = "sarvam" as const;

  async transcribe(audio: Blob, hintedLanguage?: LanguageCode): Promise<TranscriptionResult> {
    const wav = await normalizeWavUpload(audio);
    const form = new FormData();
    form.append("file", wav, "recording.wav");
    form.append("model", "saaras:v3");
    // Let Sarvam detect the tongue itself so the citizen can switch mid-sentence.
    form.append("language_code", "unknown");
    const response = await fetch(`${SARVAM_BASE}/speech-to-text-translate`, {
      method: "POST",
      headers: { "api-subscription-key": sarvamKey()! },
      body: form,
    });
    if (!response.ok) {
      throw new Error(`Sarvam STT ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as { transcript?: string; language_code?: string };
    return {
      text: (data.transcript ?? "").trim(),
      language: normalizeLanguage(data.language_code, hintedLanguage ?? DEFAULT_LANGUAGE),
      provider: this.name,
    };
  }
}

class GatewaySttProvider implements SpeechToTextProvider {
  readonly name = "lovable-ai" as const;

  async transcribe(audio: Blob, hintedLanguage?: LanguageCode): Promise<TranscriptionResult> {
    const wav = await normalizeWavUpload(audio);
    const form = new FormData();
    form.append("file", wav, "recording.wav");
    form.append("model", "openai/gpt-4o-transcribe");
    const response = await gatewayFetch("/audio/transcriptions", { method: "POST", body: form });
    const data = (await response.json()) as { text?: string };
    return {
      text: (data.text ?? "").trim(),
      language: hintedLanguage ?? DEFAULT_LANGUAGE,
      provider: this.name,
    };
  }
}

class MockSttProvider implements SpeechToTextProvider {
  readonly name = "mock" as const;

  async transcribe(_audio: Blob, hintedLanguage?: LanguageCode): Promise<TranscriptionResult> {
    return {
      text: "मुझे खेती के लिए सरकारी योजना चाहिए",
      language: hintedLanguage ?? DEFAULT_LANGUAGE,
      provider: this.name,
    };
  }
}

/** Sarvam Bulbul v3 — the preferred Indic text-to-speech engine. */
class SarvamTtsProvider implements TextToSpeechProvider {
  readonly name = "sarvam" as const;

  async synthesize(text: string, language: LanguageCode): Promise<SynthesisResult> {
    const response = await fetch(`${SARVAM_BASE}/text-to-speech`, {
      method: "POST",
      headers: {
        "api-subscription-key": sarvamKey()!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        target_language_code: getLanguage(language).sarvamCode,
        model: "bulbul:v3",
      }),
    });
    if (!response.ok) {
      throw new Error(`Sarvam TTS ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as { audios?: string[] };
    const audio = data.audios?.[0];
    if (!audio) throw new Error("Sarvam TTS returned no audio");
    return { audioBase64: audio, mimeType: "audio/wav", provider: this.name };
  }
}

class GatewayTtsProvider implements TextToSpeechProvider {
  readonly name = "lovable-ai" as const;

  async synthesize(text: string): Promise<SynthesisResult> {
    const response = await gatewayFetch("/audio/speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini-tts",
        input: text,
        voice: "alloy",
        response_format: "mp3",
      }),
    });
    return {
      audioBase64: toBase64(await response.arrayBuffer()),
      mimeType: "audio/mpeg",
      provider: this.name,
    };
  }
}

class MockTtsProvider implements TextToSpeechProvider {
  readonly name = "mock" as const;

  async synthesize(): Promise<SynthesisResult> {
    // Header-only silent WAV so the player has something valid to load.
    return {
      audioBase64:
        "UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=",
      mimeType: "audio/wav",
      provider: this.name,
    };
  }
}

export const SARVAM_TEXT_LIMIT = 450;

export function chunkForTts(text: string, limit = SARVAM_TEXT_LIMIT): string[] {
  const sentences = text
    .split(/(?<=[.!?।])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const pieces =
      sentence.length > limit ? (sentence.match(new RegExp(`.{1,${limit}}`, "g")) ?? []) : [sentence];
    for (const piece of pieces) {
      if ((current + " " + piece).trim().length > limit && current) {
        chunks.push(current.trim());
        current = piece;
      } else {
        current = `${current} ${piece}`.trim();
      }
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/** Sarvam runs on prepaid credits; when they run out we must not break the call. */
function isSarvamOutage(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Sarvam (STT|TTS) (401|402|403|429|5\d\d)/.test(message) || /No credits available/i.test(message);
}

class FallbackSttProvider implements SpeechToTextProvider {
  readonly name = "sarvam" as const;

  constructor(
    private readonly primary: SpeechToTextProvider,
    private readonly backup: SpeechToTextProvider,
  ) {}

  async transcribe(audio: Blob, hintedLanguage?: LanguageCode): Promise<TranscriptionResult> {
    try {
      return await this.primary.transcribe(audio, hintedLanguage);
    } catch (error) {
      if (!isSarvamOutage(error)) throw error;
      console.warn("Sarvam STT unavailable, falling back to Lovable AI:", error);
      return this.backup.transcribe(audio, hintedLanguage);
    }
  }
}

class FallbackTtsProvider implements TextToSpeechProvider {
  readonly name = "sarvam" as const;

  constructor(
    private readonly primary: TextToSpeechProvider,
    private readonly backup: TextToSpeechProvider,
  ) {}

  async synthesize(text: string, language: LanguageCode): Promise<SynthesisResult> {
    try {
      return await this.primary.synthesize(text, language);
    } catch (error) {
      if (!isSarvamOutage(error)) throw error;
      console.warn("Sarvam TTS unavailable, falling back to Lovable AI:", error);
      return this.backup.synthesize(text, language);
    }
  }
}

export function resolveSttProvider(): SpeechToTextProvider {
  if (sarvamKey()) {
    return lovableApiKey()
      ? new FallbackSttProvider(new SarvamSttProvider(), new GatewaySttProvider())
      : new SarvamSttProvider();
  }
  if (lovableApiKey()) return new GatewaySttProvider();
  return new MockSttProvider();
}

export function resolveTtsProvider(): TextToSpeechProvider {
  if (sarvamKey()) {
    return lovableApiKey()
      ? new FallbackTtsProvider(new SarvamTtsProvider(), new GatewayTtsProvider())
      : new SarvamTtsProvider();
  }
  if (lovableApiKey()) return new GatewayTtsProvider();
  return new MockTtsProvider();
}

function decodeBase64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/** Joins WAV parts into one playable file by rewriting the RIFF sizes. */
export function joinAudioParts(parts: Uint8Array[], mimeType: string): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  if (mimeType === "audio/wav") {
    const bodies = parts.map((part) => part.subarray(44));
    const totalBody = bodies.reduce((sum, body) => sum + body.length, 0);
    const header = new Uint8Array(parts[0]!.subarray(0, 44));
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    view.setUint32(4, 36 + totalBody, true);
    view.setUint32(40, totalBody, true);
    const output = new Uint8Array(44 + totalBody);
    output.set(header, 0);
    let offset = 44;
    for (const body of bodies) {
      output.set(body, offset);
      offset += body.length;
    }
    return output;
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
}

/**
 * Speaks a whole passage: splits it into engine-safe chunks, synthesizes them
 * all at once and stitches the audio back together so nothing is cut off.
 */
export async function synthesizeSpeech(
  text: string,
  language: LanguageCode,
  provider: TextToSpeechProvider = resolveTtsProvider(),
): Promise<SynthesisResult | null> {
  const chunks = chunkForTts(text);
  if (chunks.length === 0) return null;
  const results = await Promise.all(chunks.map((chunk) => provider.synthesize(chunk, language)));
  const mimeType = results[0]!.mimeType;
  const audio = joinAudioParts(results.map((result) => decodeBase64ToBytes(result.audioBase64)), mimeType);
  return { audioBase64: bytesToBase64(audio), mimeType, provider: provider.name };
}