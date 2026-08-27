import { auth, defineMcp } from "@lovable.dev/mcp-js";

type McpTools = Parameters<typeof defineMcp>[0]["tools"];
import searchSchemesTool from "./tools/search-schemes";
import checkEligibilityTool from "./tools/check-eligibility";
import listConversationsTool from "./tools/list-conversations";
import getConversationResultsTool from "./tools/get-conversation-results";

// The OAuth issuer must be the direct Supabase host: SUPABASE_URL is rewritten to a
// proxy on publish, and only the project ref survives unchanged.
const projectRef = import.meta.env['VITE_SUPABASE_PROJECT_ID'] ?? "project-ref-unset";

export default defineMcp({
  name: "voice-aid-india",
  title: "Voice Aid India",
  version: "0.1.0",
  instructions:
    "Tools for GenIndian AI (Voice Aid India), a voice-first assistant that matches Indian citizens to government welfare schemes. Use `search_schemes` to browse the ingested MyScheme catalogue, `check_eligibility` to run the deterministic published-rule eligibility engine for a citizen profile, and `list_my_conversations` / `get_conversation_results` to read the signed-in citizen's own assistant sessions. Eligibility verdicts come from published scheme rules only — never invent or infer a rule that is not returned.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  // Cast is needed only because the SDK's tool type declares `outputSchema` as
  // required while these tools intentionally omit it.
  tools: [
    searchSchemesTool,
    checkEligibilityTool,
    listConversationsTool,
    getConversationResultsTool,
  ] as unknown as McpTools,
});