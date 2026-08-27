import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const placeSchema = z.object({
  name: z.string().max(200),
  address: z.string().max(300),
  distanceKm: z.number(),
  googleMapsUri: z.string().url().optional(),
});

/** Tells the UI whether this citizen's Telegram chat is linked, and how to link it. */
export const getTelegramStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getBotUsername, isTelegramConfigured } = await import("@/lib/providers/telegram.server");
    if (!isTelegramConfigured()) {
      return { linked: false, botUsername: null as string | null, linkCode: null as string | null };
    }

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("telegram_chat_id, telegram_link_code")
      .eq("id", context.userId)
      .maybeSingle();

    let linkCode = profile?.telegram_link_code ?? null;
    if (!linkCode) {
      linkCode = Math.random().toString(36).slice(2, 8).toUpperCase();
      await context.supabase
        .from("profiles")
        .update({ telegram_link_code: linkCode })
        .eq("id", context.userId);
    }

    return {
      linked: Boolean(profile?.telegram_chat_id),
      botUsername: await getBotUsername(),
      linkCode,
    };
  });

/** Sends the reply, the audio podcast and nearby e-Sevai Maiyam links to Telegram. */
export const sendTelegramDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      summary: string;
      audioUrl?: string;
      places?: unknown[];
      documents?: string[];
      deliveryKey?: string;
    }) =>
      z
        .object({
          summary: z.string().min(1).max(3500),
          audioUrl: z.string().url().optional(),
          places: z.array(placeSchema).max(8).default([]),
          documents: z.array(z.string().max(160)).max(12).default([]),
          deliveryKey: z.string().min(6).max(80).optional(),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { sendTelegramAudio, sendTelegramAudioFile, sendTelegramMessage, isTelegramConfigured } =
      await import("@/lib/providers/telegram.server");
    if (!isTelegramConfigured()) {
      return { status: "failed" as const, error: "Telegram bot is not connected yet." };
    }

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("telegram_chat_id, district, state")
      .eq("id", context.userId)
      .maybeSingle();

    const chatId = profile?.telegram_chat_id?.trim();
    if (!chatId) {
      return {
        status: "failed" as const,
        error: "Open the Telegram bot and send the link code first.",
      };
    }

    const escape = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // If the browser could not share a location, still attach nearby centres
    // based on the district or state saved on the profile.
    let places = data.places;
    if (places.length === 0) {
      const area = [profile?.district, profile?.state].filter(Boolean).join(", ");
      if (area) {
        const { findCentresByArea } = await import("@/lib/providers/maps.server");
        const found = await findCentresByArea(area).catch(() => []);
        places = found.slice(0, 5).map((place) => ({
          name: place.name,
          address: place.address,
          distanceKm: place.distanceKm,
          ...(place.googleMapsUri ? { googleMapsUri: place.googleMapsUri } : {}),
        }));
      }
    }

    // Server-side guard: one delivery row per chat records which of the three
    // parts already went out, so retries never resend a part and the order is
    // always 1) summary + documents, 2) audio podcast, 3) nearby centres.
    const logs = context.supabase.from("delivery_logs");
    const key = data.deliveryKey ?? null;
    let logId: string | null = null;
    let sentParts: string[] = [];

    if (key) {
      const { data: existing } = await logs
        .select("id, parts_sent")
        .eq("user_id", context.userId)
        .eq("channel", "telegram")
        .eq("delivery_key", key)
        .maybeSingle();
      if (existing) {
        logId = existing.id as string;
        sentParts = ((existing as { parts_sent?: string[] }).parts_sent ?? []).slice();
      } else {
        const { data: created } = await logs
          .insert({
            user_id: context.userId,
            channel: "telegram",
            destination: chatId,
            status: "queued",
            delivery_key: key,
            parts_sent: [],
          })
          .select("id, parts_sent")
          .maybeSingle();
        if (created) {
          logId = created.id as string;
        } else {
          // Lost the race with a parallel retry — read the winning row.
          const { data: winner } = await logs
            .select("id, parts_sent")
            .eq("user_id", context.userId)
            .eq("channel", "telegram")
            .eq("delivery_key", key)
            .maybeSingle();
          logId = (winner?.id as string) ?? null;
          sentParts = ((winner as { parts_sent?: string[] } | null)?.parts_sent ?? []).slice();
        }
      }
    }

    const done = (part: string) => sentParts.includes(part);
    const wanted = [
      "summary",
      ...(data.audioUrl ? ["audio"] : []),
      ...(places.length > 0 ? ["places"] : []),
    ];
    if (key && wanted.every(done)) {
      return { status: "skipped" as const, error: null, parts: sentParts };
    }

    let error: string | null = null;
    let messageId: number | null = null;

    try {
      if (!done("summary")) {
      const summaryLines = [
        "<b>Your scheme summary</b>",
        "",
        escape(data.summary.slice(0, 1200)),
      ];
      if (data.documents.length > 0) {
        summaryLines.push("", "<b>Documents you need</b>");
        for (const document of data.documents.slice(0, 10)) {
          summaryLines.push(`• ${escape(document)}`);
        }
      }
        messageId = await sendTelegramMessage(chatId, summaryLines.join("\n"));
        sentParts.push("summary");
      }

      if (data.audioUrl && !done("audio")) {
        const caption = "Your 2-minute audio guide";
        try {
          const audioResponse = await fetch(data.audioUrl);
          if (!audioResponse.ok) throw new Error(`audio fetch ${audioResponse.status}`);
          const bytes = await audioResponse.arrayBuffer();
          const mimeType = data.audioUrl.includes(".mp3") ? "audio/mpeg" : "audio/wav";
          await sendTelegramAudioFile(chatId, bytes, mimeType, caption);
          sentParts.push("audio");
        } catch {
          // One quiet retry with the link; never send a plain-text fallback.
          const ok = await sendTelegramAudio(chatId, data.audioUrl, caption)
            .then(() => true)
            .catch(() => false);
          if (ok) sentParts.push("audio");
        }
      }

      if (places.length > 0 && !done("places")) {
        const placeLines = ["<b>Nearby CSC / e-Sevai Maiyam centres</b>"];
        for (const place of places) {
          const link =
            place.googleMapsUri ??
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.address}`)}`;
          const distance = place.distanceKm > 0 ? ` (${place.distanceKm.toFixed(1)} km)` : "";
          placeLines.push(
            `• <a href="${link}">${escape(place.name)}</a> — ${escape(place.address)}${distance}`,
          );
        }
        await sendTelegramMessage(chatId, placeLines.join("\n"));
        sentParts.push("places");
      }
    } catch (sendError) {
      error = sendError instanceof Error ? sendError.message : "Telegram delivery failed";
    }

    const record = {
      status: error ? "failed" : "sent",
      parts_sent: sentParts,
      error,
      ...(messageId ? { provider_message_id: String(messageId) } : {}),
    };
    if (logId) {
      await logs.update(record).eq("id", logId);
    } else {
      await logs.insert({
        user_id: context.userId,
        channel: "telegram",
        destination: chatId,
        ...record,
      });
    }

    return error
      ? { status: "failed" as const, error, parts: sentParts }
      : { status: "sent" as const, error: null, parts: sentParts };
  });
