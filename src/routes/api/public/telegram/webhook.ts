import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "crypto";

function deriveSecret(apiKey: string): string {
  return createHash("sha256").update(`telegram-webhook:${apiKey}`).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env["TELEGRAM_API_KEY"];
        if (!apiKey) return new Response("Not configured", { status: 503 });

        const provided = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(provided, deriveSecret(apiKey))) {
          return new Response("Unauthorized", { status: 401 });
        }

        const update = (await request.json()) as {
          message?: { chat?: { id?: number }; text?: string };
        };
        const chatId = update.message?.chat?.id;
        const text = (update.message?.text ?? "").trim();
        if (!chatId) return Response.json({ ok: true, ignored: true });

        const supabase = createClient(
          process.env["SUPABASE_URL"]!,
          process.env["SUPABASE_SERVICE_ROLE_KEY"]!,
          { auth: { persistSession: false } },
        );

        const { sendTelegramMessage } = await import("@/lib/providers/telegram.server");

        // Login flow: /start login_<token> delivers the sign-in code to this chat.
        const loginToken = text.match(/^\/start\s+login_([a-f0-9]{16})$/i)?.[1]?.toLowerCase();
        if (loginToken) {
          const { data: otp } = await supabase
            .from("telegram_otps")
            .select("id, code, expires_at, consumed")
            .eq("token", loginToken)
            .maybeSingle();

          if (!otp || otp.consumed || new Date(otp.expires_at as string).getTime() < Date.now()) {
            await sendTelegramMessage(
              String(chatId),
              "That login link has expired. Please tap “Send code to Telegram” in the GenIndian AI app again.",
            );
            return Response.json({ ok: true });
          }

          await supabase
            .from("telegram_otps")
            .update({ chat_id: String(chatId), delivered: true })
            .eq("id", otp.id);

          await sendTelegramMessage(
            String(chatId),
            `Your GenIndian AI login code is <b>${otp.code}</b>\n\nIt expires in 10 minutes. Do not share it with anyone.`,
          );
          return Response.json({ ok: true });
        }

        const code = (text.match(/^\/start\s+([A-Za-z0-9]{4,12})$/)?.[1] ?? "").toUpperCase();
        if (!code) {
          await sendTelegramMessage(
            String(chatId),
            "Send /start followed by the 6-character code shown in the GenIndian AI app to receive your scheme summary, audio guide and nearby e-Sevai Maiyam centres here.",
          );
          return Response.json({ ok: true });
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("telegram_link_code", code)
          .maybeSingle();

        if (!profile) {
          await sendTelegramMessage(String(chatId), "That code did not match. Please check the app and try again.");
          return Response.json({ ok: true });
        }

        await supabase
          .from("profiles")
          .update({ telegram_chat_id: String(chatId) })
          .eq("id", profile.id);

        await sendTelegramMessage(
          String(chatId),
          "Linked. Your scheme summary, audio guide and nearby e-Sevai Maiyam centres will arrive here.",
        );
        return Response.json({ ok: true });
      },
    },
  },
});
