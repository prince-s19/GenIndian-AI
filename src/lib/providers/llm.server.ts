import type { LLMProvider, LlmMessage, LlmOptions } from "./types";
import { gatewayFetch, lovableApiKey } from "./gateway.server";

const GEMINI_MODEL = "google/gemini-3.6-flash";
/** Never let one slow model call hold the whole spoken turn hostage. */
const REQUEST_TIMEOUT_MS = 9000;

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.search(/[[{]/);
  if (start === -1) throw new Error("No JSON found in model output");
  const slice = candidate.slice(start);
  return JSON.parse(slice);
}

/** Gemini through the Lovable AI Gateway (no separate Gemini account needed). */
class GeminiGatewayProvider implements LLMProvider {
  readonly name = "gemini" as const;

  async complete(messages: LlmMessage[], options: LlmOptions = {}): Promise<string> {
    const response = await gatewayFetch("/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model: GEMINI_MODEL,
        messages,
        max_tokens: Math.max(options.maxTokens ?? 160, 256),
        temperature: options.temperature ?? 0.3,
        reasoning_effort: "none",
      }),
    });
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    };
    const choice = data.choices?.[0];
    const text = choice?.message?.content?.trim() ?? "";
    // A truncated or empty generation is worse than nothing: callers have
    // sensible fallbacks, so drop fragments instead of speaking gibberish.
    if (!text) return "";
    if (choice?.finish_reason === "length" && text.split(/\s+/).length < 4) return "";
    return text;
  }

  async completeJson<T>(messages: LlmMessage[], fallback: T, options: LlmOptions = {}): Promise<T> {
    try {
      const text = await this.complete(
        [
        {
          role: "system",
          content:
            "You reply with a single valid JSON value and nothing else. No prose, no code fences.",
        },
        ...messages,
        ],
        { maxTokens: options.maxTokens ?? 220, temperature: 0 },
      );
      return extractJson(text) as T;
    } catch (error) {
      console.error("[llm] structured output failed", error);
      return fallback;
    }
  }
}

/** Deterministic offline provider so the app keeps working with no credentials. */
class MockLLMProvider implements LLMProvider {
  readonly name = "mock" as const;

  async complete(messages: LlmMessage[], _options?: LlmOptions): Promise<string> {
    const last = [...messages].reverse().find((message) => message.role === "user");
    return `DEMO MODE — offline assistant. I heard: "${last?.content?.slice(0, 200) ?? ""}".`;
  }

  async completeJson<T>(_messages: LlmMessage[], fallback: T, _options?: LlmOptions): Promise<T> {
    return fallback;
  }
}

export function resolveLLMProvider(): LLMProvider {
  if (lovableApiKey()) return new GeminiGatewayProvider();
  return new MockLLMProvider();
}