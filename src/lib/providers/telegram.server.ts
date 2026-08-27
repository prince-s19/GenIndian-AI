/** Telegram Bot API access through the Lovable connector gateway. */
const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";

type TelegramResult<T> = { ok: boolean; result?: T; description?: string };

function keys() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey || !connectionKey) throw new Error("Telegram is not connected yet.");
  return { lovableKey, connectionKey };
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env["LOVABLE_API_KEY"] && process.env["TELEGRAM_API_KEY"]);
}

export async function telegramCall<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const { lovableKey, connectionKey } = keys();
  const response = await fetch(`${GATEWAY_URL}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Telegram ${method} failed [${response.status}]: ${text.slice(0, 300)}`);
  }
  const payload = JSON.parse(text) as TelegramResult<T>;
  if (!payload.ok) throw new Error(`Telegram ${method} failed: ${payload.description ?? "unknown error"}`);
  return payload.result as T;
}

export async function getBotUsername(): Promise<string | null> {
  try {
    const me = await telegramCall<{ username?: string }>("getMe", {});
    return me.username ?? null;
  } catch {
    return null;
  }
}

export async function sendTelegramMessage(chatId: string, text: string): Promise<number> {
  const message = await telegramCall<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: false,
  });
  return message.message_id;
}

/** Sends the generated podcast. Telegram fetches the signed URL itself. */
export async function sendTelegramAudio(
  chatId: string,
  audioUrl: string,
  caption: string,
): Promise<number> {
  const message = await telegramCall<{ message_id: number }>("sendAudio", {
    chat_id: chatId,
    audio: audioUrl,
    title: "Your scheme audio guide",
    performer: "GenIndian AI",
    caption: caption.slice(0, 1000),
  });
  return message.message_id;
}

/**
 * Uploads the podcast bytes directly. Telegram often refuses to fetch signed
 * storage URLs itself ("wrong type of the web page content"), so we send the
 * file instead of the link.
 */
export async function sendTelegramAudioFile(
  chatId: string,
  audio: ArrayBuffer,
  mimeType: string,
  caption: string,
): Promise<number> {
  const { lovableKey, connectionKey } = keys();
  const extension = mimeType === "audio/mpeg" ? "mp3" : "wav";
  const form = new FormData();
  form.append("chat_id", chatId);
  form.append("title", "Your scheme audio guide");
  form.append("performer", "GenIndian AI");
  form.append("caption", caption.slice(0, 1000));
  form.append("audio", new Blob([audio], { type: mimeType }), `scheme-guide.${extension}`);

  const response = await fetch(`${GATEWAY_URL}/sendAudio`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
    },
    body: form,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Telegram sendAudio failed [${response.status}]: ${text.slice(0, 300)}`);
  }
  const payload = JSON.parse(text) as TelegramResult<{ message_id: number }>;
  if (!payload.ok) throw new Error(`Telegram sendAudio failed: ${payload.description ?? "unknown"}`);
  return payload.result!.message_id;
}
