import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

const SCHEME_COLUMNS =
  "id, name, description, benefits, eligibility_text, ministry, category, age_min, age_max, income_max, occupations, states, social_categories, gender, documents, application_process, application_url, source_url";

export default defineTool({
  name: "search_schemes",
  title: "Search government schemes",
  description:
    "Search the ingested MyScheme government welfare scheme catalogue by keyword, category or state.",
  inputSchema: {
    query: z.string().trim().describe("Free-text keywords, e.g. 'farmer loan' or 'widow pension'."),
    state: z.string().trim().optional().describe("Optional state name to filter by."),
    limit: z.number().int().optional().describe("Maximum results to return (default 8, max 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, state, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const take = Math.min(Math.max(limit ?? 8, 1), 25);
    let builder = supabase.from("schemes").select(SCHEME_COLUMNS).limit(take);
    if (query) {
      const term = query.replace(/[%,]/g, " ").trim();
      builder = builder.or(
        `name.ilike.%${term}%,description.ilike.%${term}%,benefits.ilike.%${term}%,category.ilike.%${term}%`,
      );
    }
    if (state) builder = builder.contains("states", [state]);

    const { data, error } = await builder;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { schemes: data ?? [] },
    };
  },
});