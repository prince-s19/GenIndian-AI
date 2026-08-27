import type { LanguageCode } from "@/config/languages";

export type ProviderName =
  | "sarvam"
  | "lovable-ai"
  | "gemini"
  | "google-maps"
  | "meta-whatsapp"
  | "twilio"
  | "apify"
  | "seed"
  | "mock"
  | "disabled";

export interface TranscriptionResult {
  text: string;
  language: LanguageCode;
  provider: ProviderName;
}

export interface SpeechToTextProvider {
  readonly name: ProviderName;
  transcribe(audio: Blob, hintedLanguage?: LanguageCode): Promise<TranscriptionResult>;
}

export interface SynthesisResult {
  /** base64-encoded audio payload */
  audioBase64: string;
  mimeType: string;
  provider: ProviderName;
}

export interface TextToSpeechProvider {
  readonly name: ProviderName;
  synthesize(text: string, language: LanguageCode): Promise<SynthesisResult>;
}

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmOptions {
  /** Cap the answer length so the model stops generating as soon as it can. */
  maxTokens?: number;
  temperature?: number;
  /** Override the per-request timeout (long-form scripts need more time). */
  timeoutMs?: number;
}

export interface LLMProvider {
  readonly name: ProviderName;
  complete(messages: LlmMessage[], options?: LlmOptions): Promise<string>;
  completeJson<T>(messages: LlmMessage[], fallback: T, options?: LlmOptions): Promise<T>;
}

export interface EmbeddingProvider {
  readonly name: ProviderName;
  embed(inputs: string[]): Promise<number[][]>;
}

export interface PlaceResult {
  placeId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  googleMapsUri: string;
}

export interface MapsProvider {
  readonly name: ProviderName;
  findNearbyServiceCentres(
    latitude: number,
    longitude: number,
    query: string,
  ): Promise<PlaceResult[]>;
}

export interface WhatsAppMessage {
  to: string;
  text: string;
  audioUrl?: string | undefined;
}

export interface WhatsAppResult {
  status: "sent" | "disabled" | "failed";
  providerMessageId?: string;
  error?: string;
  provider: ProviderName;
}

export interface WhatsAppProvider {
  readonly name: ProviderName;
  send(message: WhatsAppMessage): Promise<WhatsAppResult>;
}

export interface ProviderCapabilities {
  stt: ProviderName;
  tts: ProviderName;
  llm: ProviderName;
  embeddings: ProviderName;
  maps: ProviderName;
  whatsapp: ProviderName;
  schemeSource: ProviderName;
  demoMode: boolean;
}