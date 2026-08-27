const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";

export function lovableApiKey(): string | undefined {
  return process.env["LOVABLE_API_KEY"] || undefined;
}

export async function gatewayFetch(path: string, init: RequestInit): Promise<Response> {
  const key = lovableApiKey();
  if (!key) throw new Error("LOVABLE_API_KEY is not configured");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  const response = await fetch(`${GATEWAY_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Lovable AI Gateway ${response.status}: ${body.slice(0, 500)}`);
  }
  return response;
}