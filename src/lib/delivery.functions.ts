import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_LANGUAGE, isSupportedLanguage } from "@/config/languages";

/** Builds (or reuses) a 2+ minute personalised audio guide for the matched schemes. */
export const generateAudioGuide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; language?: string }) =>
    z
      .object({
        conversationId: z.string().uuid(),
        language: z.string().refine(isSupportedLanguage).default(DEFAULT_LANGUAGE),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { buildGuideScript, renderAudioGuide } = await import("@/lib/agents/audio-guide.server");
    const { assessEligibility } = await import("@/lib/agents/eligibility");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: conversation } = await context.supabase
      .from("conversations")
      .select("id, graph_state")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (!conversation) throw new Error("Conversation not found");

    // Scheme rows are written in parallel with the spoken reply, so briefly retry
    // before giving up instead of throwing a blank-screen runtime error.
    let schemeIds: string[] = [];
    for (let attempt = 0; attempt < 3 && schemeIds.length === 0; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 700));
      const { data: results } = await context.supabase
        .from("scheme_results")
        .select("scheme_id, rank")
        .eq("conversation_id", data.conversationId)
        .order("rank", { ascending: true })
        .limit(5);
      schemeIds = (results ?? []).map((row) => row.scheme_id).filter(Boolean) as string[];
    }
    if (schemeIds.length === 0) {
      return { pending: true as const, signedUrl: null, storagePath: null, script: null };
    }

    const { data: schemes } = await supabaseAdmin
      .from("schemes")
      .select(
        "id, slug, name, description, benefits, eligibility_text, age_min, age_max, income_max, occupations, states, social_categories, gender, documents, application_process, application_url, ministry, category, source_url",
      )
      .in("id", schemeIds);

    const profile = ((conversation.graph_state ?? {}) as { profile?: Record<string, unknown> })
      .profile ?? {};
    const ordered = schemeIds
      .map((id) => (schemes ?? []).find((scheme) => scheme.id === id))
      .filter(Boolean)
      .map((scheme) => assessEligibility(scheme as never, profile as never));

    const script = await buildGuideScript(ordered, profile as never, data.language);
    const guide = await renderAudioGuide({
      script,
      language: data.language,
      userId: context.userId,
      conversationId: data.conversationId,
    });
    return { pending: false as const, ...guide };
  });

/** Finds nearby government service centres for in-person help. */
export const findServiceCentres = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { latitude: number; longitude: number; query?: string }) =>
    z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        query: z.string().max(120).default("common service centre government scheme help"),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { resolveMapsProvider } = await import("@/lib/providers/maps.server");
    const provider = resolveMapsProvider();
    try {
      const places = await provider.findNearbyServiceCentres(
        data.latitude,
        data.longitude,
        data.query,
      );
      return { places, provider: provider.name, error: null as string | null };
    } catch (error) {
      return {
        places: [],
        provider: provider.name,
        error: error instanceof Error ? error.message : "Could not search nearby centres",
      };
    }
  });

/** Sends the summary (and audio guide link) to the citizen's verified WhatsApp number. */
export const sendToWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; summary: string; audioUrl?: string }) =>
    z
      .object({
        conversationId: z.string().uuid(),
        summary: z.string().min(1).max(6000),
        audioUrl: z.string().url().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { resolveWhatsAppProvider } = await import("@/lib/providers/whatsapp.server");

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("whatsapp_number")
      .eq("id", context.userId)
      .maybeSingle();

    const destination = profile?.whatsapp_number?.trim();
    if (!destination) {
      return {
        status: "failed" as const,
        error: "Add your WhatsApp number in your profile first.",
        provider: "disabled",
      };
    }

    const provider = resolveWhatsAppProvider();
    const text = data.audioUrl
      ? `${data.summary}\n\nListen to your audio guide (link valid for 24 hours):\n${data.audioUrl}`
      : data.summary;
    const result = await provider.send({ to: destination, text });

    await context.supabase.from("delivery_logs").insert({
      user_id: context.userId,
      channel: "whatsapp",
      destination,
      status: result.status,
      provider_message_id: result.providerMessageId ?? null,
      error: result.error ?? null,
    });

    return result;
  });

/** Saves the citizen's WhatsApp number and preferred language. */
export const sendSmsSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { summary: string; audioUrl?: string }) =>
    z
      .object({
        summary: z.string().min(1).max(1200),
        audioUrl: z.string().url().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { sendTwilioSms } = await import("@/lib/providers/twilio.server");

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("whatsapp_number")
      .eq("id", context.userId)
      .maybeSingle();

    const destination = profile?.whatsapp_number?.trim();
    if (!destination) {
      return {
        status: "failed" as const,
        error: "Add your mobile number in your profile first.",
        provider: "disabled",
      };
    }

    const text = data.audioUrl ? `${data.summary}\n\nAudio guide: ${data.audioUrl}` : data.summary;
    const result = await sendTwilioSms(destination, text);

    await context.supabase.from("delivery_logs").insert({
      user_id: context.userId,
      channel: "sms",
      destination,
      status: result.status,
      provider_message_id: result.providerMessageId ?? null,
      error: result.error ?? null,
    });

    return result;
  });

/** Tries WhatsApp first, then falls back to SMS via Twilio trial. */
export const sendPhoneSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { summary: string; audioUrl?: string }) =>
    z
      .object({
        summary: z.string().min(1).max(1200),
        audioUrl: z.string().url().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { resolveWhatsAppProvider } = await import("@/lib/providers/whatsapp.server");
    const { sendTwilioSms } = await import("@/lib/providers/twilio.server");

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("whatsapp_number")
      .eq("id", context.userId)
      .maybeSingle();

    const destination = profile?.whatsapp_number?.trim();
    if (!destination) {
      return {
        status: "failed" as const,
        error: "Add your mobile number in your profile first.",
        provider: "disabled",
        channel: "none" as const,
      };
    }

    const text = data.audioUrl ? `${data.summary}\n\nAudio guide: ${data.audioUrl}` : data.summary;

    // WhatsApp is only available with a verified business sender.
    const whatsapp = resolveWhatsAppProvider();
    if (whatsapp.name !== "disabled") {
      const result = await whatsapp.send({ to: destination, text });
      await context.supabase.from("delivery_logs").insert({
        user_id: context.userId,
        channel: "whatsapp",
        destination,
        status: result.status,
        provider_message_id: result.providerMessageId ?? null,
        error: result.error ?? null,
      });
      return { ...result, channel: "whatsapp" as const };
    }

    // Fall back to Twilio SMS trial.
    const result = await sendTwilioSms(destination, text);
    await context.supabase.from("delivery_logs").insert({
      user_id: context.userId,
      channel: "sms",
      destination,
      status: result.status,
      provider_message_id: result.providerMessageId ?? null,
      error: result.error ?? null,
    });
    return { ...result, channel: "sms" as const };
  });

/** Saves the citizen's WhatsApp number and preferred language. */
export const saveProfileContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { whatsappNumber: string; language?: string }) =>
    z
      .object({
        whatsappNumber: z
          .string()
          .trim()
          .regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid phone number with country code"),
        language: z.string().refine(isSupportedLanguage).default(DEFAULT_LANGUAGE),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const number = data.whatsappNumber.startsWith("+")
      ? data.whatsappNumber
      : `+91${data.whatsappNumber}`;
    const { error } = await context.supabase
      .from("profiles")
      .update({ whatsapp_number: number, preferred_language: data.language })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { whatsappNumber: number };
  });
