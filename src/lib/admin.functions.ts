import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Reads the caller's own role rows as the signed-in user. Row-level security
 * restricts this to their own roles, so the check cannot be spoofed and no
 * privileged database routine has to be callable by app users.
 */
type RoleReader = {
  from: (table: "user_roles") => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => { eq: (column: string, value: string) => { maybeSingle: () => Promise<{ data: unknown }> } };
    };
  };
};

async function isAdmin(supabase: RoleReader, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return Boolean(data);
}

async function assertAdmin(supabase: RoleReader, userId: string): Promise<void> {
  if (!(await isAdmin(supabase, userId))) throw new Error("Forbidden: admin access required");
}

/** Manually refreshes the MyScheme knowledge base and rebuilds embeddings. */
export const refreshSchemeData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { limit?: number; preferSeed?: boolean }) =>
    z
      .object({ limit: z.number().int().min(1).max(200).default(60), preferSeed: z.boolean().default(false) })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { runSchemeIngestion } = await import("@/lib/ingestion/run-ingestion.server");
    return runSchemeIngestion({
      limit: data.limit,
      preferSeed: data.preferSeed,
      triggeredBy: context.userId,
    });
  });

/** Ingestion run history for the admin console. */
export const scrapeSchemesForQuery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string; state?: string | null; limit?: number }) =>
    z
      .object({
        query: z.string().min(4).max(200),
        state: z.string().max(80).nullable().default(null),
        limit: z.number().int().min(1).max(20).default(6),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { ingestSchemesForQuery } = await import("@/lib/ingestion/targeted.server");
    return ingestSchemesForQuery(data.query, {
      state: data.state,
      limit: data.limit,
      force: true,
    });
  });

export const listIngestionRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { data } = await context.supabase
      .from("scheme_ingestion_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(20);
    const { count } = await context.supabase
      .from("schemes")
      .select("id", { count: "exact", head: true });
    return { runs: data ?? [], schemeCount: count ?? 0 };
  });

/** Whether the signed-in citizen is an administrator. */
export const getIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({
    isAdmin: await isAdmin(context.supabase as never, context.userId),
  }));