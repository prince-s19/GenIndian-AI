import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileAudio, MapPin, MessageCircle, Mic, ShieldCheck } from "lucide-react";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "@/config/languages";
import { loadLanguage, saveLanguage } from "@/config/language-store";
import { copyFor } from "@/config/copy";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GenIndian AI — Voice-first government scheme finder" },
      {
        name: "description",
        content:
          "Speak in Tamil, Hindi, Telugu or English and find the Indian government schemes you qualify for, with a spoken guide sent to WhatsApp.",
      },
      { property: "og:title", content: "GenIndian AI — Voice-first government scheme finder" },
      {
        property: "og:description",
        content:
          "Ask in your own language. GenIndian AI checks official MyScheme rules and sends a spoken step-by-step guide.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const copy = copyFor(language);

  useEffect(() => {
    setLanguage(loadLanguage());
  }, []);

  function chooseLanguage(next: LanguageCode) {
    setLanguage(next);
    saveLanguage(next);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader language={language} onLanguageChange={chooseLanguage} />

      <main>
        <section className="paper-grid border-b border-border">
          <div className="mx-auto max-w-5xl px-5 py-16 text-center sm:py-24">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-muted-foreground">
              <ShieldCheck className="size-4 text-success" aria-hidden />
              {copy.officialBadge}
            </span>
            <h1 className="mt-6 text-4xl font-bold text-foreground sm:text-6xl">{copy.tagline}</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{copy.heroLead}</p>

            <div className="mx-auto mt-10 max-w-2xl rounded-3xl border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-card-foreground">{copy.chooseLanguage}</h2>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUPPORTED_LANGUAGES.map((entry) => (
                  <button
                    key={entry.code}
                    type="button"
                    onClick={() => chooseLanguage(entry.code)}
                    aria-pressed={language === entry.code}
                    className={`rounded-full border px-4 py-2 text-base transition ${
                      language === entry.code
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:border-primary"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{copy.languageNote}</p>
            </div>

            <div className="mt-10 flex flex-col items-center gap-4">
              <Button
                asChild
                size="lg"
                className="h-16 rounded-full px-10 text-lg font-semibold shadow-lg"
              >
                <Link to="/profile" search={{ lang: language }}>
                  <Mic className="size-6" aria-hidden />
                  {copy.startSpeaking}
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-5xl gap-5 px-5 py-16 sm:grid-cols-3">
          {[
            {
              icon: Mic,
              title: copy.feature1Title,
              body: copy.feature1Body,
            },
            {
              icon: FileAudio,
              title: copy.feature2Title,
              body: copy.feature2Body,
            },
            {
              icon: MapPin,
              title: copy.feature3Title,
              body: copy.feature3Body,
            },
          ].map((feature) => (
            <article key={feature.title} className="rounded-2xl border border-border bg-card p-6">
              <feature.icon className="size-7 text-primary" aria-hidden />
              <h2 className="mt-4 text-lg font-semibold text-card-foreground">{feature.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{feature.body}</p>
            </article>
          ))}
        </section>

        <section className="border-t border-border bg-surface">
          <div className="mx-auto max-w-3xl px-5 py-14 text-center">
            <MessageCircle className="mx-auto size-8 text-primary" aria-hidden />
            <h2 className="mt-4 text-2xl font-semibold text-foreground">
              {copy.rulesTitle}
            </h2>
            <p className="mt-3 text-muted-foreground">{copy.rulesBody}</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        {copy.footerNote}
      </footer>
    </div>
  );
}
