import { gatewayFetch, lovableApiKey } from "./gateway.server";
import type { EmbeddingProvider } from "./types";

export const EMBEDDING_MODEL = "google/gemini-embedding-2";
export const EMBEDDING_DIMENSIONS = 3072;

class GatewayEmbeddingProvider implements EmbeddingProvider {
  readonly name = "lovable-ai" as const;

  async embed(inputs: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    // Gemini embedding accepts at most 100 inputs per request.
    for (let i = 0; i < inputs.length; i += 50) {
      const batch = inputs.slice(i, i + 50);
      const response = await gatewayFetch("/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: EMBEDDING_MODEL, input: batch }),
      });
      const data = (await response.json()) as {
        data?: Array<{ index: number; embedding: number[] }>;
      };
      const ordered = [...(data.data ?? [])].sort((a, b) => a.index - b.index);
      vectors.push(...ordered.map((entry) => entry.embedding));
    }
    return vectors;
  }
}

/** Deterministic hashing embedding — keeps semantic search usable offline. */
class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = "mock" as const;

  async embed(inputs: string[]): Promise<number[][]> {
    return inputs.map((input) => {
      const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
      const tokens = input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
      for (const token of tokens) {
        let hash = 2166136261;
        for (let i = 0; i < token.length; i += 1) {
          hash ^= token.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
        const slot = Math.abs(hash) % EMBEDDING_DIMENSIONS;
        vector[slot] = (vector[slot] ?? 0) + 1;
      }
      const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
      return vector.map((value) => value / norm);
    });
  }
}

export function resolveEmbeddingProvider(): EmbeddingProvider {
  if (lovableApiKey()) return new GatewayEmbeddingProvider();
  return new MockEmbeddingProvider();
}