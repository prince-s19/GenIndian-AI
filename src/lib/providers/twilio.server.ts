import type { WhatsAppMessage, WhatsAppProvider, WhatsAppResult } from "./types";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";

function twilioConfig() {
  return {
    lovableKey: process.env["LOVABLE_API_KEY"] || undefined,
    connectionKey: process.env["TWILIO_API_KEY"] || undefined,
    whatsappFrom: process.env["TWILIO_WHATSAPP_FROM"] || undefined,
    smsFrom: process.env["TWILIO_SMS_FROM"] || undefined,
  };
}

export function isTwilioWhatsAppConfigured() {
  const { lovableKey, connectionKey, whatsappFrom } = twilioConfig();
  return Boolean(lovableKey && connectionKey && whatsappFrom);
}

export function isTwilioSmsConfigured() {
  const { lovableKey, connectionKey, smsFrom } = twilioConfig();
  return Boolean(lovableKey && connectionKey && smsFrom);
}

function normalise(number: string) {
  const trimmed = number.trim();
  return trimmed.startsWith("+") ? trimmed : `+${trimmed.replace(/^0+/, "")}`;
}

/** Sends one Twilio message (SMS or WhatsApp) through the Lovable connector gateway. */
async function sendTwilioMessage(params: {
  to: string;
  from: string;
  body: string;
  mediaUrl?: string | undefined;
}): Promise<WhatsAppResult> {
  const { lovableKey, connectionKey } = twilioConfig();
  if (!lovableKey || !connectionKey) {
    return { status: "disabled", provider: "twilio", error: "Twilio connection is not linked." };
  }
  const form = new URLSearchParams({
    To: params.to,
    From: params.from,
    Body: params.body.slice(0, 1500),
  });
  if (params.mediaUrl) form.set("MediaUrl", params.mediaUrl);

  try {
    const response = await fetch(`${GATEWAY_URL}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": connectionKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    });
    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Twilio gateway request failed [${response.status}]: ${errorBody}`);
      return {
        status: "failed",
        provider: "twilio",
        error: `Twilio request failed [${response.status}]: ${errorBody.slice(0, 400)}`,
      };
    }
    const body = (await response.json().catch(() => ({}))) as { sid?: string };
    const result: WhatsAppResult = { status: "sent", provider: "twilio" };
    if (body.sid) result.providerMessageId = body.sid;
    return result;
  } catch (error) {
    return {
      status: "failed",
      provider: "twilio",
      error: error instanceof Error ? error.message : "Twilio send failed",
    };
  }
}

export class TwilioWhatsAppProvider implements WhatsAppProvider {
  readonly name = "twilio" as const;

  async send(message: WhatsAppMessage): Promise<WhatsAppResult> {
    const { whatsappFrom } = twilioConfig();
    if (!whatsappFrom) {
      return {
        status: "disabled",
        provider: this.name,
        error: "TWILIO_WHATSAPP_FROM is not configured.",
      };
    }
    return sendTwilioMessage({
      to: `whatsapp:${normalise(message.to)}`,
      from: whatsappFrom.startsWith("whatsapp:") ? whatsappFrom : `whatsapp:${normalise(whatsappFrom)}`,
      body: message.text,
      mediaUrl: message.audioUrl,
    });
  }
}

/** Sends a plain SMS summary via Twilio. */
export async function sendTwilioSms(to: string, text: string): Promise<WhatsAppResult> {
  const { smsFrom } = twilioConfig();
  if (!smsFrom) {
    return {
      status: "disabled",
      provider: "twilio",
      error: "SMS is not configured yet — add your Twilio sender number.",
    };
  }
  return sendTwilioMessage({ to: normalise(to), from: normalise(smsFrom), body: text });
}