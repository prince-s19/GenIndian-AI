import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
import { assessEligibility } from "@/lib/agents/eligibility";
import type { CitizenProfile } from "@/lib/agents/profile";

const SCHEME_COLUMNS =
  "id, slug, name, description, benefits, eligibility_text, age_min, age_max, income_max, occupations, states, social_categories, gender, documents, application_process, application_url, ministry, category, source_url";

export default defineTool({
  name: "check_eligibility",
  title: "Check scheme eligibility",
  description:
    "Run the deterministic eligibility rules for a citizen profile and return matching schemes with a rule-by-rule verdict. Eligibility is decided by published scheme rules, never guessed.",
  inputSchema: {
    age: z.number().int().optional().describe("Age in years."),
    gender: z.enum(["male", "female", "other"]).optional(),
    occupation: z.string().trim().optional().describe("Work or occupation, e.g. 'farmer'."),
    annualIncome: z.number().optional().describe("Yearly family income in rupees."),
    state: z.string().trim().optional(),
    socialCategory: z.enum(["SC", "ST", "OBC", "General", "EWS", "Minority"]).optional(),
    needs: z.array(z.string()).optional().describe("What help is needed, e.g. ['housing']."),
    limit: z.number().int().optional().describe("Maximum schemes to assess (default 10, max 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, ...profileInput }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const take = Math.min(Math.max(limit ?? 10, 1), 25);
    const { data, error } = await supabase.from("schemes").select(SCHEME_COLUMNS).limit(take);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const profile = profileInput as CitizenProfile;
    const assessments = (data ?? [])
      .map((scheme) => assessEligibility(scheme as never, profile))
      .sort((a, b) => b.score - a.score)
      .map((assessment) => ({
        scheme: assessment.scheme.name,
        verdict: assessment.verdict,
        score: assessment.score,
        rules: assessment.rules,
        missingFields: assessment.missingFields,
        sourceUrl: assessment.scheme.source_url,
      }));

    return {
      content: [{ type: "text", text: JSON.stringify(assessments, null, 2) }],
      structuredContent: { assessments },
    };
  },
});