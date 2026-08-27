import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Mic, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from "@/config/languages";
import { copyFor } from "@/config/copy";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import {
  ONBOARDING_FIELDS,
  ONBOARDING_QUESTIONS,
  askOnboardingQuestion,
  speakOnboardingLine,
  submitOnboardingAnswer,
  type OnboardingField,
} from "@/lib/onboarding.functions";
import { getBasicProfile, saveBasicProfile, type BasicProfile } from "@/lib/profile.functions";

export const Route = createFileRoute("/profile")({
  validateSearch: z.object({
    lang: z.string().refine(isSupportedLanguage).default(DEFAULT_LANGUAGE),
  }),
  head: () => ({
    meta: [
      { title: "Tell us about you — GenIndian AI" },
      {
        name: "description",
        content:
          "Answer a few short questions out loud — your name, age, work and state — so GenIndian AI can match the right government schemes.",
      },
      { property: "og:title", content: "Tell us about you — GenIndian AI" },
      {
        property: "og:description",
        content: "A short spoken introduction so we can find the schemes meant for you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

const FIELD_LABEL: Record<OnboardingField, string> = {
  full_name: "Name",
  age: "Age",
  gender: "Gender",
  occupation: "Work",
  annual_income: "Yearly income",
  state: "State",
};

const DETAIL_FIELDS: Array<{ key: string; label: string; type: "text" | "number" }> = [
  { key: "full_name", label: "Name", type: "text" },
  { key: "age", label: "Age", type: "number" },
  { key: "gender", label: "Gender", type: "text" },
  { key: "occupation", label: "Work", type: "text" },
  { key: "annual_income", label: "Yearly family income (₹)", type: "number" },
  { key: "state", label: "State", type: "text" },
  { key: "district", label: "District", type: "text" },
  { key: "social_category", label: "Social category", type: "text" },
];


function ProfilePage() {
  const { lang } = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading, signedOut } = useAuth();
  const [language, setLanguage] = useState<LanguageCode>(lang as LanguageCode);
  const copy = copyFor(language);

  const recorder = useVoiceRecorder();
  const askFn = useServerFn(askOnboardingQuestion);
  const answerFn = useServerFn(submitOnboardingAnswer);
  const lineFn = useServerFn(speakOnboardingLine);

  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState(ONBOARDING_QUESTIONS[ONBOARDING_FIELDS[0]]);
  const [answers, setAnswers] = useState<Partial<Record<OnboardingField, string>>>({});
  const [busy, setBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const askedRef = useRef<number>(-1);
  const activeRef = useRef(false);
  const attemptsRef = useRef(0);
  const [status, setStatus] = useState<string>("");

  const loadProfileFn = useServerFn(getBasicProfile);
  const saveProfileFn = useServerFn(saveBasicProfile);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [savingDetails, setSavingDetails] = useState(false);

  const field = ONBOARDING_FIELDS[Math.min(index, ONBOARDING_FIELDS.length - 1)]!;
  const done = index >= ONBOARDING_FIELDS.length;

  useEffect(() => {
    if (!loading && !user && signedOut) void navigate({ to: "/auth", replace: true });
  }, [loading, user, signedOut, navigate]);

  useEffect(() => () => {
    activeRef.current = false;
  }, []);

  // Load whatever is already stored so details survive refreshes.
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const stored = (await loadProfileFn({})) as BasicProfile;
        const filled = Object.fromEntries(
          Object.entries(stored ?? {})
            .filter(([, value]) => value !== null && value !== undefined && value !== "")
            .map(([key, value]) => [key, String(value)]),
        );
        setDetails(filled);
        // Never re-ask something the citizen already answered: keep those
        // answers and jump to the first field that is still missing.
        const known = ONBOARDING_FIELDS.filter((entry) => filled[entry]);
        if (known.length > 0) {
          setAnswers(
            Object.fromEntries(known.map((entry) => [entry, filled[entry]!])) as Partial<
              Record<OnboardingField, string>
            >,
          );
          const firstMissing = ONBOARDING_FIELDS.findIndex((entry) => !filled[entry]);
          setIndex(firstMissing === -1 ? ONBOARDING_FIELDS.length : firstMissing);
        }
      } catch {
        // Details are optional — the voice flow still works.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function saveDetails() {
    setSavingDetails(true);
    try {
      await saveProfileFn({
        data: {
          full_name: details["full_name"]?.trim() || null,
          age: details["age"] ? Number(details["age"]) : null,
          gender: details["gender"]?.trim() || null,
          occupation: details["occupation"]?.trim() || null,
          annual_income: details["annual_income"] ? Number(details["annual_income"]) : null,
          state: details["state"]?.trim() || null,
          district: details["district"]?.trim() || null,
          social_category: details["social_category"]?.trim() || null,
        },
      });
      toast.success("Your details are saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your details.");
    } finally {
      setSavingDetails(false);
    }
  }

  async function play(base64: string | null, mimeType: string | null): Promise<void> {
    const element = audioRef.current;
    if (!element || !base64) return;
    element.src = `data:${mimeType ?? "audio/wav"};base64,${base64}`;
    try {
      await element.play();
      await new Promise<void>((resolve) => {
        element.onended = () => resolve();
        element.onerror = () => resolve();
      });
    } catch {
      // Autoplay can be blocked — the question is on screen anyway.
    }
  }

  /** Speak the current question, then listen hands-free for the answer. */
  async function runStep(step: number) {
    if (step >= ONBOARDING_FIELDS.length) return;
    const current = ONBOARDING_FIELDS[step]!;
    activeRef.current = true;
    setQuestion(ONBOARDING_QUESTIONS[current]);
    try {
      const spoken = (await askFn({ data: { field: current, language } })) as {
        text: string;
        audioBase64: string | null;
        mimeType: string | null;
      };
      setQuestion(spoken.text);
      await play(spoken.audioBase64, spoken.mimeType);
    } catch {
      // Keep going with the on-screen question.
    }
    if (!activeRef.current) return;
    const ok = await recorder.start({
      silenceMs: 1200,
      maxWaitMs: 10000,
      onSilence: () => void captureAnswer(step),
    });
    if (!ok) toast.error("Microphone is not available.");
  }

  async function captureAnswer(step: number) {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await recorder.stop();
      if (!blob || blob.size < 4000) {
        setBusy(false);
        if (activeRef.current) void runStep(step);
        return;
      }
      const form = new FormData();
      form.append("audio", blob, "answer.wav");
      form.append("field", ONBOARDING_FIELDS[step]!);
      form.append("language", language);
      const result = (await answerFn({ data: form })) as {
        transcript: string;
        language: LanguageCode;
        value: string | number | null;
        retry: boolean;
        confirmation: { text: string; audioBase64: string | null; mimeType: string | null };
      };
      // The citizen may have switched language mid-flow — follow them everywhere.
      setLanguage(result.language);
      if (result.value !== null && result.value !== "") {
        setAnswers((prev) => ({ ...prev, [ONBOARDING_FIELDS[step]!]: String(result.value) }));
        setDetails((prev) => ({ ...prev, [ONBOARDING_FIELDS[step]!]: String(result.value) }));
      }

      // Always say back what we stored, or ask again when it was unclear.
      setStatus(result.confirmation.text);
      setBusy(false);
      await play(result.confirmation.audioBase64, result.confirmation.mimeType);

      if (result.retry && attemptsRef.current < 2) {
        attemptsRef.current += 1;
        if (activeRef.current) void runStep(step);
        return;
      }

      attemptsRef.current = 0;
      const next = step + 1;
      setIndex(next);
      if (activeRef.current && next < ONBOARDING_FIELDS.length) void runStep(next);
      else {
        activeRef.current = false;
        const done = (await lineFn({
          data: { text: "I saved your profile. Let us start talking now.", language: result.language },
        })) as { text: string; audioBase64: string | null; mimeType: string | null };
        setStatus(done.text);
        await play(done.audioBase64, done.mimeType);
      }
    } catch (error) {
      setBusy(false);
      activeRef.current = false;
      toast.error(error instanceof Error ? error.message : "Could not hear that. Try again.");
    }
  }

  function begin() {
    if (askedRef.current === index) return;
    askedRef.current = index;
    attemptsRef.current = 0;
    void runStep(index);
  }

  function skip() {
    activeRef.current = false;
    recorder.cancel();
    attemptsRef.current = 0;
    const next = index + 1;
    setIndex(next);
    askedRef.current = -1;
    if (next < ONBOARDING_FIELDS.length) {
      askedRef.current = next;
      void runStep(next);
    }
  }

  return (
    <div className="gemini-sky min-h-screen bg-background">
      <SiteHeader language={language} onLanguageChange={setLanguage} />
      <audio ref={audioRef} className="sr-only" />

      <main className="mx-auto flex min-h-[80vh] max-w-xl flex-col items-center justify-center px-6 py-10 text-center">
        <p className="text-sm font-medium text-muted-foreground">
          {done ? "All done" : `${index + 1} / ${ONBOARDING_FIELDS.length}`}
        </p>

        <h1 className="mt-4 text-3xl font-normal leading-snug text-foreground sm:text-4xl" aria-live="polite">
          {done ? copy.greeting : question}
        </h1>

        <p className="mt-3 min-h-6 text-sm text-muted-foreground">
          {busy
            ? copy.thinking
            : recorder.isRecording
              ? copy.listening
              : status
                ? status
                : done
                  ? ""
                  : copy.startSpeaking}
        </p>

        {!done ? (
          <div className="relative mt-10 flex flex-col items-center">
            {recorder.isRecording ? (
              <div
                className="voice-blob pointer-events-none absolute -z-10 bg-primary/25 blur-3xl transition-[width,height] duration-150"
                style={{
                  width: `${180 + recorder.level * 220}px`,
                  height: `${180 + recorder.level * 220}px`,
                }}
                aria-hidden
              />
            ) : null}
            <button
              type="button"
              onClick={begin}
              disabled={busy}
              aria-label={copy.startSpeaking}
              className={`glass-primary flex size-28 items-center justify-center rounded-full text-primary-foreground transition active:scale-95 disabled:opacity-70 ${
                recorder.isRecording ? "mic-pulse" : ""
              }`}
            >
              {busy ? (
                <Loader2 className="size-10 animate-spin" aria-hidden />
              ) : (
                <Mic className="size-12" aria-hidden />
              )}
            </button>
            <Button variant="ghost" className="glass mt-6 rounded-full" onClick={skip}>
              <SkipForward className="size-4" aria-hidden />
              Skip this question
            </Button>
          </div>
        ) : (
          <Button
            size="lg"
            className="glass-primary mt-10 h-14 rounded-full px-8 text-base text-primary-foreground"
            onClick={() => void navigate({ to: "/assist", search: { lang: language, live: true } })}
          >
            <Check className="size-5" aria-hidden />
            {copy.startSpeaking}
          </Button>
        )}

        <dl className="mt-12 grid w-full grid-cols-2 gap-3 text-left">
          {ONBOARDING_FIELDS.map((entry) => (
            <div key={entry} className="glass rounded-2xl px-4 py-3">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {FIELD_LABEL[entry]}
              </dt>
              <dd className="truncate text-sm font-medium text-foreground">
                {answers[entry] ?? "—"}
              </dd>
            </div>
          ))}
        </dl>

        <section className="glass mt-8 w-full rounded-3xl p-5 text-left">
          <h2 className="text-base font-medium text-foreground">Your saved details</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            You can type or correct anything here. These details are used to match schemes and to
            find your nearest e-Sevai Maiyam.
          </p>
          <form
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void saveDetails();
            }}
          >
            {DETAIL_FIELDS.map(({ key, label, type }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`profile-${key}`} className="text-xs text-muted-foreground">
                  {label}
                </Label>
                <Input
                  id={`profile-${key}`}
                  type={type}
                  inputMode={type === "number" ? "numeric" : "text"}
                  value={details[key] ?? ""}
                  onChange={(event) =>
                    setDetails((prev) => ({ ...prev, [key]: event.target.value }))
                  }
                  className="rounded-xl"
                />
              </div>
            ))}
            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={savingDetails}
                className="glass-primary mt-2 h-11 w-full rounded-full text-primary-foreground"
              >
                {savingDetails ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                Save my details
              </Button>
            </div>
          </form>
        </section>

        <Button
          variant="ghost"
          className="glass mt-6 rounded-full text-muted-foreground"
          onClick={() => void navigate({ to: "/assist", search: { lang: language, live: true } })}
        >
          Skip and start talking
        </Button>
      </main>
    </div>
  );
}
