import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_conversation_results",
  title: "Get matched schemes for a conversation",
  description:
    "Return the ranked scheme matches, eligibility verdicts and spoken transcript for one of the signed-in citizen's own conversations.",
  inputSchema: {
    conversationId: z.string().uuid().describe("Conversation id from list_my_conversations."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ conversationId }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);

    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("id, language, status, graph_state")
      .eq("id", conversationId)
      .maybeSingle();
    if (conversationError) {
      return { content: [{ type: "text", text: conversationError.message }], isError: true };
    }
    if (!conversation) {
      return { content: [{ type: "text", text: "Conversation not found" }], isError: true };
    }

    const [{ data: results }, { data: messages }] = await Promise.all([
      supabase
        .from("scheme_results")
        .select("rank, verdict, score, reasons, scheme_id")
        .eq("conversation_id", conversationId)
        .order("rank", { ascending: true }),
      supabase
        .from("messages")
        .select("role, content, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true }),
    ]);

    const payload = {
      conversation: {
        id: conversation.id,
        language: conversation.language,
        status: conversation.status,
        profile: (conversation.graph_state as { profile?: unknown } | null)?.profile ?? {},
      },
      schemeResults: results ?? [],
      messages: messages ?? [],
    };

    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  },
});