import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ExternalLink,
  FileAudio,
  Loader2,
  MapPin,
  Mic,
  Keyboard,
  Volume2,
  X,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from "@/config/languages";
import { loadLanguage, saveLanguage } from "@/config/language-store";
import { copyFor } from "@/config/copy";
import { SiteHeader } from "@/components/site-header";
import { RetrievalProgress } from "@/components/retrieval-progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { getConversation, processVoiceTurn, speakLine, type AssistantTurnResponse } from "@/lib/assistant.functions";
import {
  findServiceCentres,
  generateAudioGuide,
} from "@/lib/delivery.functions";
import { getTelegramStatus, sendTelegramDelivery } from "@/lib/telegram.functions";


export const Route = createFileRoute("/assist")({
  validateSearch: z.object({
    lang: z.string().refine(isSupportedLanguage).default(DEFAULT_LANGUAGE),
    live: z.boolean().optional(),
    c: z.string().uuid().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Voice assistant — GenIndian AI" },
      {
        name: "description",
        content:
          "Speak naturally about your situation and GenIndian AI matches official government schemes, explains eligibility and sends a spoken guide.",
      },
      { property: "og:title", content: "Voice assistant — GenIndian AI" },
      {
        property: "og:description",
        content: "Talk in Tamil, Hindi, Telugu or English and get your matched government schemes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistPage,
});

const VERDICT_STYLE: Record<string, string> = {
  eligible: "bg-success text-success-foreground",
  likely_eligible: "bg-info text-info-foreground",
  needs_info: "bg-warning text-warning-foreground",
  not_eligible: "bg-muted text-muted-foreground",
};

const ACTIVE_CONVERSATION_KEY = "genindian.active-conversation";
const PENDING_GUIDE_KEY = "genindian.pending-audio-guide";

/** Gemini-style four-point gradient spark. */
function Spark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id="gi-spark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8543f" />
          <stop offset="35%" stopColor="#f2b705" />
          <stop offset="70%" stopColor="#2f7ce0" />
          <stop offset="100%" stopColor="#1aa260" />
        </linearGradient>
      </defs>
      <path
        fill="url(#gi-spark)"
        d="M24 1c1.6 9.4 5.2 15.4 11.6 19.1C39 22 42.6 23.2 47 24c-9.6 1.6-15.7 5.2-19.4 11.6C25.8 39 24.7 42.6 24 47c-1.6-9.6-5.2-15.7-11.6-19.4C9 25.8 5.4 24.7 1 24c9.6-1.6 15.7-5.2 19.4-11.6C22.2 9 23.3 5.4 24 1Z"
      />
    </svg>
  );
}

function AssistPage() {
  const { lang, live: autoLive, c: resumeId } = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading, signedOut } = useAuth();
  const [language, setLanguage] = useState<LanguageCode>(lang as LanguageCode);
  const copy = copyFor(language);

  /** The picked language is strict: it never changes on its own. */
  function chooseLanguage(next: LanguageCode) {
    setLanguage(next);
    saveLanguage(next);
  }

  useEffect(() => {
    const stored = loadLanguage();
    if (stored !== lang) setLanguage(stored);
    else saveLanguage(lang as LanguageCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recorder = useVoiceRecorder();
  const turnFn = useServerFn(processVoiceTurn);
  const conversationFn = useServerFn(getConversation);
  const speakFn = useServerFn(speakLine);
  const guideFn = useServerFn(generateAudioGuide);
  const centresFn = useServerFn(findServiceCentres);
  const telegramStatusFn = useServerFn(getTelegramStatus);
  const telegramSendFn = useServerFn(sendTelegramDelivery);


  const [turn, setTurn] = useState<AssistantTurnResponse | null>(null);
  const [history, setHistory] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [thinking, setThinking] = useState(false);
  const [typed, setTyped] = useState("");
  const [guideUrl, setGuideUrl] = useState<string | null>(null);
  const [busyGuide, setBusyGuide] = useState(false);
  const [showText, setShowText] = useState(false);
  const [centres, setCentres] = useState<
    { name: string; address: string; distanceKm: number; googleMapsUri?: string }[]
  >([]);
  const [telegram, setTelegram] = useState<{
    linked: boolean;
    botUsername: string | null;
    linkCode: string | null;
  } | null>(null);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [live, setLive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [blockedAudio, setBlockedAudio] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const busyRef = useRef(false);
  const greetedRef = useRef(false);
  const guideForRef = useRef<string | null>(null);
  const guideAudioRef = useRef<HTMLAudioElement | null>(null);
  const sentForRef = useRef<string | null>(null);
  const restoredRef = useRef(false);

  useEffect(() => () => {
    handsFreeRef.current = false;
  }, []);

  useEffect(() => {
    if (!loading && !user && signedOut) void navigate({ to: "/auth", replace: true });
  }, [loading, user, signedOut, navigate]);

  // Every visit starts a fresh chat unless ?c=<id> asks to reopen a past one
  // from the history page. Only the opaque conversation id is kept in-browser.
  useEffect(() => {
    if (loading || !user || restoredRef.current || typeof window === "undefined") return;
    restoredRef.current = true;
    const conversationId = resumeId ?? null;
    if (!conversationId) {
      window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
      window.localStorage.removeItem(PENDING_GUIDE_KEY);
      return;
    }
    window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversationId);
    void (async () => {
      try {
        const snapshot = await conversationFn({ data: { conversationId } });
        if (!snapshot?.conversation) {
          window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
          window.localStorage.removeItem(PENDING_GUIDE_KEY);
          return;
        }
        const graphState = (snapshot.conversation.graph_state ?? {}) as {
          profile?: AssistantTurnResponse["profile"];
        };
        const restoredHistory = snapshot.messages
          .filter((message) => message.role === "user" || message.role === "assistant")
          .map((message) => ({
            role: message.role as "user" | "assistant",
            text: message.content,
          }));
        const lastAssistant = [...restoredHistory].reverse().find((message) => message.role === "assistant");
        setHistory(restoredHistory);
        setLanguage(snapshot.conversation.language as LanguageCode);
        setTurn({
          conversationId: snapshot.conversation.id,
          transcript: "",
          language: snapshot.conversation.language as LanguageCode,
          reply: lastAssistant?.text ?? "",
          replyAudioBase64: null,
          replyAudioMimeType: null,
          stage: snapshot.conversation.status === "matched" ? "results" : "gathering",
          followUpField: null,
          profile: graphState.profile ?? {},
          completeness: 0,
          schemes: snapshot.schemes as AssistantTurnResponse["schemes"],
          summary: lastAssistant?.text ?? "",
          providers: { stt: "sarvam", llm: "lovable-ai", tts: "sarvam" },
          liveScrape: { scrapeAttempted: false, scraped: 0 },
        });
        if (snapshot.guideUrl) {
          setGuideUrl(snapshot.guideUrl);
          window.localStorage.removeItem(PENDING_GUIDE_KEY);
        }
      } catch {
        // Keep the id so a temporary network failure can recover next visit.
      }
    })();
  }, [conversationFn, loading, user, resumeId]);

  /** Plays the spoken reply; browsers can block autoplay, so we expose a tap-to-hear fallback. */
  async function playReply(base64: string, mimeType: string | null) {
    const element = audioRef.current;
    if (!element) return;
    // Never let two voices talk over each other.
    stopAllAudio();
    element.src = `data:${mimeType ?? "audio/mpeg"};base64,${base64}`;
    try {
      await element.play();
      setSpeaking(true);
      setBlockedAudio(false);
      // Resolve only when the reply has finished, so hands-free can listen again.
      await new Promise<void>((resolve) => {
        element.onended = () => {
          setSpeaking(false);
          resolve();
        };
        element.onerror = () => {
          setSpeaking(false);
          resolve();
        };
      });
    } catch {
      setSpeaking(false);
      setBlockedAudio(true);
    }
  }

  /** Silences the reply voice and the podcast before anything new starts. */
  function stopAllAudio() {
    for (const element of [audioRef.current, guideAudioRef.current]) {
      if (!element) continue;
      element.onended = null;
      element.pause();
      try {
        element.currentTime = 0;
      } catch {
        // Some browsers throw before metadata loads — harmless.
      }
    }
    setSpeaking(false);
  }

  const profileEntries = useMemo(
    () =>
      Object.entries(turn?.profile ?? {}).filter(
        ([, value]) => value !== undefined && value !== null && String(value).length > 0,
      ),
    [turn],
  );

  async function submitTurn(payload: { blob?: Blob | null; text?: string }): Promise<boolean> {
    if (!user) {
      void navigate({ to: "/auth", replace: true });
      return false;
    }
    setThinking(true);
    try {
      const form = new FormData();
      if (payload.blob) form.append("audio", payload.blob, "speech.wav");
      if (payload.text) form.append("text", payload.text);
      form.append("language", language);
      form.append("speak", "true");
      if (turn?.conversationId) form.append("conversationId", turn.conversationId);

      const result = (await turnFn({ data: form })) as AssistantTurnResponse;
      // Nothing was heard — keep the session alive and listen again.
      if (!result.transcript && !result.reply) return false;
      setTurn(result);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, result.conversationId);
      }
      // Strict language: whatever the citizen picked stays, even if speech
      // recognition thinks it heard another tongue.
      setHistory((prev) => [
        ...prev,
        ...(result.transcript ? [{ role: "user" as const, text: result.transcript }] : []),
        { role: "assistant" as const, text: result.reply },
      ]);
      if (result.replyAudioBase64) {
        await playReply(result.replyAudioBase64, result.replyAudioMimeType);
      }
      return true;
    } catch (error) {
      handsFreeRef.current = false;
      setHandsFree(false);
      const message = error instanceof Error ? error.message : "Something went wrong";
      if (/unauthori[sz]ed/i.test(message)) {
        toast.error("Your session expired. Please sign in again.");
        void navigate({ to: "/auth", replace: true });
        return false;
      }
      toast.error(message);
      return false;
    } finally {
      setThinking(false);
    }
  }

  /** Hands-free loop: listen -> auto-detect end of speech -> answer -> listen again. */
  async function listenOnce() {
    if (!handsFreeRef.current || busyRef.current || recorder.isRecording) return;
    const ok = await recorder.start({
        silenceMs: 850,
        maxWaitMs: 7000,
        minSpeechMs: 200,
      onSilence: () => void finishTurn(),
    });
    if (!ok) {
      handsFreeRef.current = false;
      setHandsFree(false);
      toast.error("Microphone is not available. You can type instead.");
    }
  }

  async function finishTurn() {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const blob = await recorder.stop();
      // Anything tiny is silence, not speech — just keep listening.
      if (blob && blob.size > 4000) await submitTurn({ blob });
    } finally {
      busyRef.current = false;
    }
    if (handsFreeRef.current) void listenOnce();
  }

  function stopHandsFree() {
    handsFreeRef.current = false;
    setHandsFree(false);
    recorder.cancel();
  }

  function toggleHandsFree() {
    if (handsFreeRef.current) {
      stopHandsFree();
      return;
    }
    handsFreeRef.current = true;
    setHandsFree(true);
    void listenOnce();
  }

  /** Opens live voice, greets aloud, then starts listening automatically. */
  async function startLiveSession() {
    setLive(true);
    if (handsFreeRef.current) return;
    handsFreeRef.current = true;
    setHandsFree(true);
    setHistory((prev) =>
      prev.length === 0 ? [{ role: "assistant", text: copy.greeting }] : prev,
    );
    try {
      const spoken = (await speakFn({ data: { text: copy.greeting, language } })) as {
        audioBase64: string | null;
        mimeType: string | null;
      };
      if (spoken.audioBase64) await playReply(spoken.audioBase64, spoken.mimeType);
    } catch {
      // Greeting audio is optional — keep the conversation going.
    }
    if (handsFreeRef.current) void listenOnce();
  }

  // Landing page sends ?live=true — jump straight into the spoken conversation.
  useEffect(() => {
    if (!autoLive || greetedRef.current || loading || !user) return;
    greetedRef.current = true;
    void startLiveSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLive, loading, user]);

  async function makeGuide() {
    if (!turn) return;
    setBusyGuide(true);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PENDING_GUIDE_KEY, turn.conversationId);
      }
      const guide = await requestGuide(turn.conversationId);
      if (guide.pending || !guide.signedUrl) {
        toast.info("Still matching schemes — try again in a moment.");
        return;
      }
      setGuideUrl(guide.signedUrl);
      if (typeof window !== "undefined") window.localStorage.removeItem(PENDING_GUIDE_KEY);
      toast.success(copy.audioGuide);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not build the guide");
    } finally {
      setBusyGuide(false);
    }
  }

  async function requestGuide(conversationId: string) {
    let lastError: unknown;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const guide = (await guideFn({
          data: { conversationId, language },
        })) as { signedUrl: string | null; pending?: boolean };
        if (!guide.pending && guide.signedUrl) return guide;
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
    if (lastError instanceof Error) throw lastError;
    return { pending: true as const, signedUrl: null };
  }

  /**
   * As soon as schemes are matched, build the 2-minute spoken guide on its own
   * and play it — the citizen never has to find a button.
   */
  useEffect(() => {
    if (!turn || turn.schemes.length === 0 || busyGuide) return;
    const key = `${turn.conversationId}:${language}:${turn.schemes.map((s) => s.id).join(",")}`;
    if (guideForRef.current === key) return;
    guideForRef.current = key;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PENDING_GUIDE_KEY, turn.conversationId);
    }
    void (async () => {
      setBusyGuide(true);
      try {
        // Share the written report the moment the answer is ready — the
        // podcast follows in the same chat as soon as it finishes building.
        if (sentForRef.current !== turn.conversationId) {
          sentForRef.current = turn.conversationId;
          setTimeout(() => void deliverTelegram(null, true), 1500);
        }
        const guide = await requestGuide(turn.conversationId);
        if (guide.pending || !guide.signedUrl) {
          guideForRef.current = null;
          return;
        }
        setGuideUrl(guide.signedUrl);
        if (typeof window !== "undefined") window.localStorage.removeItem(PENDING_GUIDE_KEY);
        const element = guideAudioRef.current;
        // The guide is a two-minute podcast — pause the mic while it plays so
        // the assistant does not hear itself, then resume listening after.
        const wasHandsFree = handsFreeRef.current;
        if (element) {
          if (wasHandsFree) {
            handsFreeRef.current = false;
            recorder.cancel();
          }
          stopAllAudio();
          element.src = guide.signedUrl;
          element.onended = () => {
            if (wasHandsFree) {
              handsFreeRef.current = true;
              void listenOnce();
            }
          };
          await element.play().catch(() => {
            setBlockedAudio(true);
            if (wasHandsFree) {
              handsFreeRef.current = true;
              void listenOnce();
            }
          });
        }
        // Deliver the summary, podcast and nearby centres to Telegram
        // automatically — once per chat, with no button to press.
        // The server-side guard skips any part already delivered, so calling
        // again only adds the podcast when the text went out earlier.
        void deliverTelegram(guide.signedUrl, true);
      } catch {
        guideForRef.current = null;
      } finally {
        setBusyGuide(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, language]);

  // Quietly look up nearby centres as soon as schemes are matched, so the
  // Telegram message carries exact map links. Denied location is fine — the
  // server falls back to the saved district/state.
  useEffect(() => {
    if (!turn || turn.schemes.length === 0 || centres.length > 0) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const result = (await centresFn({
            data: {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              query: "CSC e-Sevai Maiyam common service centre",
            },
          })) as { places: typeof centres; error: string | null };
          if (!result.error) setCentres(result.places);
        } catch {
          // Silent — the server-side district lookup still applies.
        }
      },
      () => undefined,
      { timeout: 6000, maximumAge: 300000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  function locateMe() {
    if (!navigator.geolocation) {
      toast.error("Location is not available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const result = (await centresFn({
          data: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            query: "CSC e-Sevai Maiyam common service centre",
          },
        })) as { places: typeof centres; error: string | null };
        if (result.error) toast.error(result.error);
        setCentres(result.places);
      },
      () => toast.error("Please allow location access to find nearby help."),
    );
  }

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    const load = async () => {
      try {
        const status = (await telegramStatusFn({})) as {
          linked: boolean;
          botUsername: string | null;
          linkCode: string | null;
        };
        if (cancelled) return;
        setTelegram(status);
        // Once linked there is nothing left to poll for.
        if (status.linked && timer) clearInterval(timer);
      } catch {
        if (!cancelled) setTelegram(null);
      }
    };
    void load();
    // Friends who just tapped "Connect Telegram" get picked up automatically.
    timer = setInterval(() => void load(), 6000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  /** Sends the reply, the audio podcast and nearby e-Sevai Maiyam links to Telegram. */
  async function deliverTelegram(audioUrl?: string | null, silent = false) {
    if (!turn) return;
    if (telegram && !telegram.linked) {
      // Never fail quietly — this is the #1 reason a user gets no Telegram messages.
      toast.error("Connect Telegram first to receive your summary, audio guide and centre links.");
      return;
    }
    const link = audioUrl ?? guideUrl;
    setSendingTelegram(true);
    try {
      const result = (await telegramSendFn({
        data: {
          summary: (turn.summary || turn.reply).slice(0, 3500),
          deliveryKey: turn.conversationId,
          ...(link ? { audioUrl: link } : {}),
          documents: Array.from(
            new Set(turn.schemes.flatMap((scheme) => scheme.documents ?? [])),
          ).slice(0, 10),
          places: centres.map((centre) => ({
            name: centre.name,
            address: centre.address,
            distanceKm: centre.distanceKm,
            ...(centre.googleMapsUri ? { googleMapsUri: centre.googleMapsUri } : {}),
          })),
        },
      })) as { status: string; error?: string | null };
      if (result.status === "sent") toast.success("Sent to your Telegram chat.");
      else if (result.status === "skipped") {
        if (!silent) toast.success("Already sent to your Telegram chat.");
      } else if (!silent) toast.error(result.error ?? "Telegram delivery failed");
    } catch (error) {
      if (!silent) toast.error(error instanceof Error ? error.message : "Telegram delivery failed");
    } finally {
      setSendingTelegram(false);
    }
  }


  return (
    <div className="gemini-sky min-h-dvh-safe bg-background pb-44">
      <SiteHeader language={language} onLanguageChange={chooseLanguage} />
      <audio ref={audioRef} className="sr-only" />
      <audio ref={guideAudioRef} className="sr-only" />

      <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        {telegram && !telegram.linked && telegram.botUsername ? (
          <Card className="border-primary/40 bg-primary/5">
            <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-medium text-foreground">{copy.telegramLinkHint}</p>
                <p className="text-muted-foreground">
                  {copy.telegramSendCode}{" "}
                  <span className="font-mono">/start {telegram.linkCode}</span>
                </p>
              </div>
              <Button asChild className="h-12 shrink-0 rounded-full px-6 text-base">
                <a
                  href={`https://t.me/${telegram.botUsername}?start=${telegram.linkCode ?? ""}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Send className="size-5" aria-hidden />
                  Connect Telegram
                </a>
              </Button>
            </CardContent>
          </Card>
        ) : null}
        <section aria-live="polite" className="space-y-3">
          {history.length === 0 ? (
            <div className="flex min-h-[52vh] flex-col items-center justify-center text-center">
              <Spark className="size-12 spark-float" />
              <h1 className="mt-6 max-w-md text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                {copy.heroLead}
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">{copy.startSpeaking}</p>
            </div>
          ) : (
            history.map((entry, index) => (
              <div
                key={`${entry.role}-${index}`}
                className={`rise-in ${
                  entry.role === "user"
                    ? "ml-auto max-w-[85%] rounded-3xl rounded-br-md bg-primary px-4 py-3 text-primary-foreground shadow-sm"
                    : "mr-auto max-w-[90%] rounded-3xl rounded-bl-md bg-transparent px-1 py-2 text-foreground"
                }`}
              >
                {entry.role === "assistant" ? (
                  <span className="flex gap-3">
                    <Spark className="mt-0.5 size-5 shrink-0" />
                    <span>{entry.text}</span>
                  </span>
                ) : (
                  entry.text
                )}
              </div>
            ))
          )}
          {thinking ? <RetrievalProgress language={lang as LanguageCode} /> : null}
          {!thinking && (turn?.liveScrape.scraped ?? 0) > 0 ? (
            <Badge variant="secondary" className="gap-1 text-xs">
              {copy.freshlyFetched} · {turn?.liveScrape.scraped}
            </Badge>
          ) : null}
        </section>

        {profileEntries.length > 0 ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{copy.yourAnswers}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {profileEntries.map(([key, value]) => (
                  <Badge key={key} variant="secondary" className="text-sm">
                    {key}: {Array.isArray(value) ? value.join(", ") : String(value)}
                  </Badge>
                ))}
              </div>
              <Progress value={Math.round((turn?.completeness ?? 0) * 100)} />
            </CardContent>
          </Card>
        ) : null}

        {turn && turn.schemes.length > 0 ? (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">{copy.schemesFound}</h2>
            {turn.schemes.map((scheme) => (
              <Card key={scheme.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-lg">{scheme.name}</CardTitle>
                    <Badge className={VERDICT_STYLE[scheme.verdict] ?? ""}>
                      {scheme.verdict === "eligible"
                        ? copy.eligible
                        : scheme.verdict === "likely_eligible"
                          ? copy.likelyEligible
                          : scheme.verdict === "needs_info"
                            ? copy.needsInfo
                            : copy.notEligible}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {scheme.ministry} · {scheme.category}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{scheme.benefits}</p>
                  {scheme.documents.length > 0 ? (
                    <div>
                      <p className="font-medium">{copy.documents}</p>
                      <ul className="list-inside list-disc text-muted-foreground">
                        {scheme.documents.map((doc) => (
                          <li key={doc}>{doc}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {scheme.reasons.length > 0 ? (
                    <details className="rounded-lg bg-surface p-3">
                      <summary className="cursor-pointer font-medium">{copy.whyThis}</summary>
                      <ul className="mt-2 space-y-1 text-muted-foreground">
                        {scheme.reasons.map((reason) => (
                          <li key={`${reason.rule}-${reason.detail}`}>
                            <span className="font-medium">{reason.rule}</span> — {reason.status}:{" "}
                            {reason.detail}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <a
                    href={scheme.applicationUrl ?? scheme.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary underline"
                  >
                    {copy.officialPage}
                    <ExternalLink className="size-4" aria-hidden />
                  </a>
                </CardContent>
              </Card>
            ))}

            <Card>
              <CardContent className="space-y-4 pt-6">
                {guideUrl ? <audio controls src={guideUrl} className="w-full" /> : null}

                <Button variant="secondary" className="glass h-12 w-full rounded-full text-base" onClick={locateMe}>
                  <MapPin className="size-5" aria-hidden />
                  {copy.findNearby}
                </Button>
                {centres.map((centre) => (
                  <div key={centre.name + centre.address} className="rounded-lg border border-border p-3 text-sm">
                    <p className="font-medium">{centre.name}</p>
                    <p className="text-muted-foreground">{centre.address}</p>
                    <p className="text-muted-foreground">
                      {centre.distanceKm.toFixed(1)} {copy.kmAway}
                    </p>
                    {centre.googleMapsUri ? (
                      <a
                        href={centre.googleMapsUri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary underline"
                      >
                        {copy.openInMaps}
                        <ExternalLink className="size-4" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                ))}

                <Button
                  className="glass h-12 w-full rounded-full text-base"
                  variant="secondary"
                  disabled={sendingTelegram || !telegram?.linked}
                  onClick={() => void deliverTelegram()}
                >
                  {sendingTelegram ? (
                    <Loader2 className="size-5 animate-spin" aria-hidden />
                  ) : (
                    <Send className="size-5" aria-hidden />
                  )}
                  {copy.sendTelegram}
                </Button>
                {telegram && !telegram.linked ? (
                  <p className="text-xs text-muted-foreground">
                    {copy.telegramLinkHint}{" "}
                    {telegram.botUsername ? (
                      <a
                        href={`https://t.me/${telegram.botUsername}?start=${telegram.linkCode ?? ""}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline"
                      >
                        @{telegram.botUsername}
                      </a>
                    ) : (
                      "the GenIndian Telegram bot"
                    )}{" "}
                    {copy.telegramSendCode}{" "}
                    <span className="font-mono">/start {telegram.linkCode}</span>.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">{copy.telegramAutoNote}</p>
                )}

              </CardContent>
            </Card>
          </section>
        ) : null}
      </main>

      {/* Voice-first dock: one big mic, one document button, a small optional text box */}
      <div className="fixed inset-x-0 bottom-0 z-40 safe-bottom px-4 pt-2">
        <div className="mx-auto flex max-w-md flex-col items-center gap-3">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => void makeGuide()}
              disabled={!turn || busyGuide}
              aria-label={copy.makeAudioGuide}
              className="glass flex size-14 items-center justify-center rounded-full text-foreground transition active:scale-95 disabled:opacity-40"
            >
              {busyGuide ? (
                <Loader2 className="size-6 animate-spin" aria-hidden />
              ) : (
                <FileAudio className="size-6" aria-hidden />
              )}
            </button>

            <button
              type="button"
              onClick={() => void startLiveSession()}
              aria-label={handsFree ? copy.tapToStop : copy.startSpeaking}
              className={`glass-primary flex size-20 items-center justify-center rounded-full text-primary-foreground transition active:scale-95 ${
                handsFree ? "mic-pulse" : ""
              }`}
            >
              <Mic className="size-9" aria-hidden />
            </button>

            <button
              type="button"
              onClick={() => setShowText((value) => !value)}
              aria-label={copy.typeInstead}
              className="glass flex size-14 items-center justify-center rounded-full text-muted-foreground transition active:scale-95"
            >
              <Keyboard className="size-6" aria-hidden />
            </button>
          </div>

          {showText ? (
            <form
              className="glass flex w-full items-center gap-2 rounded-full px-3 py-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                if (!typed.trim()) return;
                void submitTurn({ text: typed.trim() });
                setTyped("");
              }}
            >
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={copy.typeInstead}
                aria-label={copy.typeInstead}
                className="h-9 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
              />

              <Button type="submit" size="icon" className="size-8 rounded-full" aria-label={copy.send}>
                <Send className="size-4" aria-hidden />
              </Button>
            </form>
          ) : (
            <p className="text-[11px] text-muted-foreground">{copy.startSpeaking}</p>
          )}
        </div>
      </div>

      {live ? (
        <div className="gemini-sky fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <Spark className="size-12 spark-float" />
            <p className="mt-6 max-w-md text-2xl font-normal leading-snug text-foreground">
              {speaking
                  ? (history.filter((entry) => entry.role === "assistant").at(-1)?.text ?? copy.playing)
                : recorder.isRecording
                  ? copy.listening
                  : (history.filter((entry) => entry.role === "assistant").at(-1)?.text ?? copy.heroLead)}
            </p>
            {thinking ? (
              <div className="mt-4 w-full max-w-sm">
                <RetrievalProgress language={lang as LanguageCode} compact />
              </div>
            ) : null}
          </div>

          <div className="relative flex items-end justify-center gap-4 px-6 pb-12">
            {recorder.isRecording ? (
              <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2">
                <div
                  className="voice-blob bg-primary/30 blur-2xl transition-[width,height] duration-150"
                  style={{
                    width: `${200 + recorder.level * 260}px`,
                    height: `${200 + recorder.level * 260}px`,
                  }}
                />
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => toggleHandsFree()}
              aria-label={handsFree ? copy.tapToStop : copy.startSpeaking}
              className="glass-strong relative flex h-20 w-32 items-center justify-center overflow-hidden rounded-[3rem] transition active:scale-95"
            >
              <span
                className="absolute inset-x-0 bottom-0 bg-primary/70 blur-md transition-[height] duration-100"
                style={{ height: `${20 + recorder.level * 70}%` }}
                aria-hidden
              />
              {recorder.isRecording ? (
                <span className="relative flex h-6 items-end gap-1" aria-hidden>
                  {[0, 1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      className="voice-bar w-[4px] rounded-full bg-primary-foreground"
                      style={{ height: "100%", animationDelay: `${bar * 0.12}s` }}
                    />
                  ))}
                </span>
              ) : (
                <Mic className="relative size-7 text-foreground" aria-hidden />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                stopHandsFree();
                setLive(false);
              }}
              aria-label="Close live voice"
              className="glass flex size-14 items-center justify-center rounded-full transition active:scale-95"
            >
              <X className="size-6" aria-hidden />
            </button>
          </div>

          <div className="px-6 pb-8">
            <form
              className="glass mx-auto flex w-full max-w-xl items-center gap-2 rounded-full px-3 py-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                if (!typed.trim()) return;
                stopHandsFree();
                void submitTurn({ text: typed.trim() });
                setTyped("");
              }}
            >
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                onPaste={(event) => {
                  const pasted = event.clipboardData.getData("text");
                  if (!pasted) return;
                  event.preventDefault();
                  setTyped((current) => `${current}${pasted}`.replace(/\s+/g, " ").trim());
                }}
                placeholder={copy.typeInstead}
                aria-label={copy.typeInstead}
                className="h-9 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
              />
              <Button type="submit" size="icon" className="size-8 rounded-full" aria-label={copy.send}>
                <Send className="size-4" aria-hidden />
              </Button>
            </form>
          </div>
        </div>
      ) : null}

      {blockedAudio ? (
        <button
          type="button"
          onClick={() => void audioRef.current?.play().then(() => setBlockedAudio(false))}
          className="fixed bottom-28 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground shadow-lg"
        >
          <Volume2 className="size-4" aria-hidden />
          {copy.playing}
        </button>
      ) : null}
    </div>
  );
}