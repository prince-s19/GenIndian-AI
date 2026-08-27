import { useEffect, useState } from "react";
import { Loader2, Globe, Search, Sparkles } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { copyFor } from "@/config/copy";
import type { LanguageCode } from "@/config/languages";

/**
 * Plain-language progress for a question in flight. We cannot stream the
 * server's stages, so the timings mirror what actually happens: stored schemes
 * answer instantly, and only a slow turn means Apify is fetching MyScheme pages.
 */
const STAGES = [
  { at: 0, key: "searchingSaved", Icon: Search, value: 25 },
  { at: 2600, key: "fetchingLive", Icon: Globe, value: 65 },
  { at: 9000, key: "almostReady", Icon: Sparkles, value: 90 },
] as const;

export function RetrievalProgress({
  language,
  compact = false,
}: {
  language: LanguageCode;
  compact?: boolean;
}) {
  const copy = copyFor(language);
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    const timers = STAGES.slice(1).map((stage, index) =>
      window.setTimeout(() => setStep(index + 1), stage.at),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const stage = STAGES[step]!;
  const { Icon } = stage;
  const label = copy[stage.key];

  if (compact) {
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground rise-in">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        <span>{label}</span>
      </p>
    );
  }

  return (
    <div
      className="space-y-2 rounded-xl border bg-card/60 p-3 rise-in"
      role="status"
      aria-live="polite"
    >
      <p className="flex items-center gap-2 text-sm text-foreground">
        <Icon className="size-4 text-primary" aria-hidden />
        <span>{label}</span>
        <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" aria-hidden />
      </p>
      <Progress value={stage.value} className="h-1.5" />
    </div>
  );
}
