import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const detailsSchema = z.object({
  full_name: z.string().trim().max(120).optional().nullable(),
  age: z.number().int().min(0).max(120).optional().nullable(),
  gender: z.string().trim().max(30).optional().nullable(),
  occupation: z.string().trim().max(120).optional().nullable(),
  annual_income: z.number().min(0).max(100_000_000).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  district: z.string().trim().max(80).optional().nullable(),
  social_category: z.string().trim().max(30).optional().nullable(),
});

export type BasicProfile = z.infer<typeof detailsSchema>;

/** Reads the citizen's stored basic details for the profile page. */
export const getBasicProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select(
        "full_name, age, gender, occupation, annual_income, state, district, social_category",
      )
      .eq("id", context.userId)
      .maybeSingle();
    return (data ?? {}) as BasicProfile;
  });

/** Saves the basic details typed (or spoken) on the profile page. */
export const saveBasicProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: BasicProfile) => detailsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const patch = {
      full_name: data.full_name ?? null,
      age: data.age ?? null,
      gender: data.gender ?? null,
      occupation: data.occupation ?? null,
      annual_income: data.annual_income ?? null,
      state: data.state ?? null,
      district: data.district ?? null,
      social_category: data.social_category ?? null,
    };
    const { error } = await context.supabase
      .from("profiles")
      .update(patch)
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { saved: true as const };
  });
