import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Client = SupabaseClient<Database>;

/** Lists past chats (most recent first) for the history page. */
export async function listConversationSummaries(supabase: Client, userId: string) {
  const { data } = await supabase
    .from("conversations")
    .select("id, title, language, status, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(50);

  const conversations = data ?? [];
  if (conversations.length === 0) return [];

  const { data: messages } = await supabase
    .from("messages")
    .select("conversation_id, role, content, created_at")
    .in("conversation_id", conversations.map((row) => row.id))
    .order("created_at", { ascending: true });

  return conversations.map((conversation) => {
    const rows = (messages ?? []).filter((row) => row.conversation_id === conversation.id);
    const firstUser = rows.find((row) => row.role === "user");
    const lastAssistant = [...rows].reverse().find((row) => row.role === "assistant");
    return {
      id: conversation.id,
      language: conversation.language,
      status: conversation.status,
      createdAt: conversation.created_at,
      updatedAt: conversation.updated_at,
      title: conversation.title ?? firstUser?.content?.slice(0, 90) ?? "Voice conversation",
      preview: lastAssistant?.content?.slice(0, 160) ?? "",
      messageCount: rows.length,
    };
  });
}

export async function loadConversationSnapshot(
  supabase: Client,
  userId: string,
  conversationId: string,
) {
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, language, graph_state, status")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!conversation) return null;

  const [{ data: messages }, { data: resultRows }, { data: guideRow }] = await Promise.all([
    supabase
      .from("messages")
      .select("role, content, language, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("scheme_results")
      .select("scheme_id, eligibility_status, explanation, rank")
      .eq("conversation_id", conversationId)
      .eq("user_id", userId)
      .order("rank", { ascending: true }),
    supabaseAdmin
      .from("audio_guides")
      .select("storage_path")
      .eq("conversation_id", conversationId)
      .eq("user_id", userId)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const schemeIds = (resultRows ?? []).map((row) => row.scheme_id).filter(Boolean) as string[];
  const { data: schemeRows } = schemeIds.length
    ? await supabaseAdmin
        .from("schemes")
        .select(
          "id, name, benefits, documents, application_process, application_url, source_url, ministry, category",
        )
        .in("id", schemeIds)
    : { data: [] };

  const schemes = (resultRows ?? []).flatMap((result) => {
    const scheme = (schemeRows ?? []).find((entry) => entry.id === result.scheme_id);
    if (!scheme) return [];
    return [{
      id: scheme.id,
      name: scheme.name,
      verdict: result.eligibility_status,
      score: 0,
      benefits: scheme.benefits ?? "UNKNOWN",
      documents: scheme.documents ?? [],
      applicationProcess: scheme.application_process ?? "UNKNOWN",
      applicationUrl: scheme.application_url,
      sourceUrl: scheme.source_url,
      ministry: scheme.ministry ?? "UNKNOWN",
      category: scheme.category ?? "UNKNOWN",
      reasons: result.explanation
        ? [{ rule: "Eligibility", status: result.eligibility_status, detail: result.explanation }]
        : [],
      missingFields: [],
    }];
  });

  let signedUrl: string | null = null;
  if (guideRow?.storage_path) {
    const { data } = await supabaseAdmin.storage
      .from("audio-guides")
      .createSignedUrl(guideRow.storage_path, 60 * 60 * 24);
    signedUrl = data?.signedUrl ?? null;
  }

  return {
    conversation,
    messages: messages ?? [],
    schemes,
    guideUrl: signedUrl,
  };
}