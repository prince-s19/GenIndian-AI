import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquare, Mic, Loader2 } from "lucide-react";
import { DEFAULT_LANGUAGE, type LanguageCode } from "@/config/languages";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { listConversations } from "@/lib/assistant.functions";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Your past chats — GenIndian AI" },
      {
        name: "description",
        content:
          "Open any earlier GenIndian AI voice conversation, re-read the scheme answers, or start a fresh chat.",
      },
      { property: "og:title", content: "Your past chats — GenIndian AI" },
      {
        property: "og:description",
        content: "Every saved voice conversation about government schemes, ready to reopen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HistoryPage,
});

type ChatSummary = {
  id: string;
  language: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  preview: string;
  messageCount: number;
};

function HistoryPage() {
  const navigate = useNavigate();
  const { user, loading, signedOut } = useAuth();
  const [language, setLanguage] = useState<LanguageCode>(DEFAULT_LANGUAGE);
  const listFn = useServerFn(listConversations);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);

  useEffect(() => {
    if (!loading && !user && signedOut) void navigate({ to: "/auth", replace: true });
  }, [loading, user, signedOut, navigate]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        setChats((await listFn({})) as ChatSummary[]);
      } catch {
        setChats([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <div className="gemini-sky min-h-screen bg-background">
      <SiteHeader language={language} onLanguageChange={setLanguage} />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">Your past chats</h1>
          <Button asChild className="ml-auto h-11 rounded-full">
            <Link to="/assist" search={{ lang: language, live: true }}>
              <Mic className="size-4" aria-hidden />
              New chat
            </Link>
          </Button>
        </div>

        {chats === null ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading your chats…
          </p>
        ) : chats.length === 0 ? (
          <p className="text-muted-foreground">
            No saved chats yet. Start speaking and every conversation will appear here.
          </p>
        ) : (
          chats.map((chat) => (
            <Card key={chat.id}>
              <CardContent className="space-y-2 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <MessageSquare className="size-4 text-muted-foreground" aria-hidden />
                  <p className="font-medium">{chat.title}</p>
                  <Badge variant="secondary">{chat.messageCount} messages</Badge>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {new Date(chat.updatedAt).toLocaleString()}
                  </span>
                </div>
                {chat.preview ? (
                  <p className="line-clamp-2 text-sm text-muted-foreground">{chat.preview}</p>
                ) : null}
                <Button asChild variant="secondary" size="sm" className="rounded-full">
                  <Link to="/assist" search={{ lang: chat.language as LanguageCode, c: chat.id }}>
                    Open this chat
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </main>
    </div>
  );
}
