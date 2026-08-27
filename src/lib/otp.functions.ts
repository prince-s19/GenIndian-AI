import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const phoneSchema = z
  .string()
  .trim()
  .transform((value) => (value.startsWith("+") ? value : `+91${value.replace(/\D/g, "")}`))
  .refine((value) => /^\+\d{10,15}$/.test(value), "Enter a valid mobile number with country code");

/**
 * Starts a Telegram login: creates a one-time code plus a deep link. The bot
 * sends the code to the citizen's Telegram chat when they tap the link.
 */
export const requestTelegramOtp = createServerFn({ method: "POST" })
  .inputValidator((input: { phone: string }) => z.object({ phone: phoneSchema }).parse(input))
  .handler(async ({ data }) => {
    const { randomInt, randomBytes } = await import("node:crypto");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isTelegramConfigured, getBotUsername } = await import(
      "@/lib/providers/telegram.server"
    );

    if (!isTelegramConfigured()) {
      return { sent: false as const, error: "Telegram login is not connected yet." };
    }
    const username = await getBotUsername();
    if (!username) {
      return { sent: false as const, error: "Could not reach the Telegram bot. Try again." };
    }

    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await supabaseAdmin
      .from("telegram_otps")
      .select("id", { count: "exact", head: true })
      .eq("phone", data.phone)
      .gte("created_at", since);
    if ((count ?? 0) >= 5) {
      return { sent: false as const, error: "Too many codes requested. Please wait a few minutes." };
    }

    const token = randomBytes(8).toString("hex");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { error } = await supabaseAdmin.from("telegram_otps").insert({
      phone: data.phone,
      token,
      code,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
    if (error) return { sent: false as const, error: "Could not start login. Try again." };

    return {
      sent: true as const,
      phone: data.phone,
      token,
      botUrl: `https://t.me/${username}?start=login_${token}`,
      botUsername: username,
    };
  });

/** Verifies a Telegram-delivered code and returns one-time sign-in credentials. */
export const verifyTelegramOtp = createServerFn({ method: "POST" })
  .inputValidator((input: { token: string; code: string }) =>
    z
      .object({ token: z.string().trim().regex(/^[a-f0-9]{16}$/), code: z.string().trim().regex(/^\d{6}$/) })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { randomUUID } = await import("node:crypto");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: row } = await supabaseAdmin
      .from("telegram_otps")
      .select("id, phone, code, expires_at, attempts, consumed, delivered")
      .eq("token", data.token)
      .maybeSingle();

    if (!row || row.consumed) return { verified: false as const, error: "Request a new code." };
    if (new Date(row.expires_at).getTime() < Date.now()) {
      return { verified: false as const, error: "That code expired. Request a new one." };
    }
    if (row.attempts >= 5) {
      return { verified: false as const, error: "Too many attempts. Request a new code." };
    }
    if (row.code !== data.code) {
      await supabaseAdmin
        .from("telegram_otps")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      return { verified: false as const, error: "Incorrect code. Please try again." };
    }

    await supabaseAdmin.from("telegram_otps").update({ consumed: true }).eq("id", row.id);

    const email = `p${row.phone.replace(/\D/g, "")}@phone.genindian.app`;
    const password = randomUUID();

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { phone: row.phone, login_method: "telegram_otp" },
    });

    if (createError && !created?.user) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const existing = list?.users.find((user) => user.email === email);
      if (!existing) return { verified: false as const, error: "Could not sign you in. Try again." };
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
        password,
      });
      if (updateError) return { verified: false as const, error: "Could not sign you in. Try again." };
    }

    return { verified: true as const, email, password };
  });

/** Sends a 6-digit login code over SMS and stores only its hash. */
export const requestPhoneOtp = createServerFn({ method: "POST" })
  .inputValidator((input: { phone: string }) => z.object({ phone: phoneSchema }).parse(input))
  .handler(async ({ data }) => {
    const { createHash, randomInt } = await import("node:crypto");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sendTwilioSms, isTwilioSmsConfigured } = await import("@/lib/providers/twilio.server");

    if (!isTwilioSmsConfigured()) {
      return {
        sent: false as const,
        error: "SMS login is not configured yet — use demo mode to continue.",
      };
    }

    // Basic throttle: at most 3 codes per number in 10 minutes.
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await supabaseAdmin
      .from("phone_otps")
      .select("id", { count: "exact", head: true })
      .eq("phone", data.phone)
      .gte("created_at", since);
    if ((count ?? 0) >= 3) {
      return { sent: false as const, error: "Too many codes requested. Please try again later." };
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = createHash("sha256").update(`${data.phone}:${code}`).digest("hex");

    const { error: insertError } = await supabaseAdmin.from("phone_otps").insert({
      phone: data.phone,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    if (insertError) return { sent: false as const, error: "Could not start login. Try again." };

    const result = await sendTwilioSms(
      data.phone,
      `Your GenIndian AI verification code is: ${code}`,
    );
    if (result.status !== "sent") {
      return {
        sent: false as const,
        error: result.error ?? "Could not send the SMS code. Try demo mode instead.",
      };
    }
    return { sent: true as const, phone: data.phone };
  });

/** Verifies the code and returns one-time credentials the browser exchanges for a session. */
export const verifyPhoneOtp = createServerFn({ method: "POST" })
  .inputValidator((input: { phone: string; code: string }) =>
    z.object({ phone: phoneSchema, code: z.string().trim().regex(/^\d{6}$/) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { createHash, randomUUID } = await import("node:crypto");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: row } = await supabaseAdmin
      .from("phone_otps")
      .select("id, code_hash, expires_at, attempts, consumed")
      .eq("phone", data.phone)
      .eq("consumed", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!row) return { verified: false as const, error: "Request a new code." };
    if (new Date(row.expires_at).getTime() < Date.now()) {
      return { verified: false as const, error: "That code expired. Request a new one." };
    }
    if (row.attempts >= 5) {
      return { verified: false as const, error: "Too many attempts. Request a new code." };
    }

    const codeHash = createHash("sha256").update(`${data.phone}:${data.code}`).digest("hex");
    if (codeHash !== row.code_hash) {
      await supabaseAdmin
        .from("phone_otps")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      return { verified: false as const, error: "Incorrect code. Please try again." };
    }

    await supabaseAdmin.from("phone_otps").update({ consumed: true }).eq("id", row.id);

    // Deterministic account per verified mobile number.
    const email = `p${data.phone.replace(/\D/g, "")}@phone.genindian.app`;
    const password = randomUUID();

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: data.phone,
      phone_confirm: true,
      user_metadata: { phone: data.phone, login_method: "phone_otp" },
    });

    if (createError && !created?.user) {
      // Existing account — find it and rotate to the one-time password.
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const existing = list?.users.find((user) => user.email === email);
      if (!existing) return { verified: false as const, error: "Could not sign you in. Try again." };
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
        password,
      });
      if (updateError) return { verified: false as const, error: "Could not sign you in. Try again." };
    }

    return { verified: true as const, email, password };
  });