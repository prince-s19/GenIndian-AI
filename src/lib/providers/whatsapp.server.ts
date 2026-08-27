import type { WhatsAppMessage, WhatsAppProvider, WhatsAppResult } from "./types";
import { TwilioWhatsAppProvider, isTwilioWhatsAppConfigured } from "./twilio.server";

function config() {
  return {
    token: process.env["WHATSAPP_ACCESS_TOKEN"] || undefined,
    phoneNumberId: process.env["WHATSAPP_PHONE_NUMBER_ID"] || undefined,
  };
}

class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = "meta-whatsapp" as const;

  async send(message: WhatsAppMessage): Promise<WhatsAppResult> {
    const { token, phoneNumberId } = config();
    try {
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: message.to,
            type: "text",
            text: { body: message.text.slice(0, 4000) },
          }),
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id: string }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        return {
          status: "failed",
          error: body.error?.message ?? `WhatsApp API ${response.status}`,
          provider: this.name,
        };
      }
      const result: WhatsAppResult = { status: "sent", provider: this.name };
      if (body.messages?.[0]?.id) result.providerMessageId = body.messages[0].id;
      return result;
    } catch (error) {
      return {
        status: "failed",
        error: error instanceof Error ? error.message : "WhatsApp send failed",
        provider: this.name,
      };
    }
  }
}

class DisabledWhatsAppProvider implements WhatsAppProvider {
  readonly name = "disabled" as const;

  async send(): Promise<WhatsAppResult> {
    return {
      status: "disabled",
      error: "WhatsApp delivery is not configured yet — the guide is saved in the app instead.",
      provider: this.name,
    };
  }
}

export function resolveWhatsAppProvider(): WhatsAppProvider {
  const { token, phoneNumberId } = config();
  // Twilio (linked via Lovable connector) takes priority when a sender is configured.
  if (isTwilioWhatsAppConfigured()) return new TwilioWhatsAppProvider();
  if (token && phoneNumberId) return new MetaWhatsAppProvider();
  return new DisabledWhatsAppProvider();
}