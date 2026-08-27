import { Link } from "@tanstack/react-router";
import { History, Languages, LogOut, Sparkles, UserRound } from "lucide-react";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "@/config/languages";
import { copyFor } from "@/config/copy";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";

export function SiteHeader({
  language,
  onLanguageChange,
}: {
  language: LanguageCode;
  onLanguageChange: (language: LanguageCode) => void;
}) {
  const { user, loading, signedOut, signOut } = useAuth();
  const copy = copyFor(language);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="safe-top mx-auto flex max-w-6xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
        <Link to="/" className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <span className="truncate text-base whitespace-nowrap sm:text-lg">{copy.appName}</span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {user ? (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/history">
                  <History className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{copy.history}</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/profile">
                  <UserRound className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{copy.profile}</span>
                </Link>
              </Button>
            </>
          ) : null}
          <Select value={language} onValueChange={(value) => onLanguageChange(value as LanguageCode)}>
            <SelectTrigger
              className="h-10 w-[4.5rem] px-2 sm:w-[9.5rem] sm:px-3"
              aria-label={copy.chooseLanguage}
            >
              <Languages className="size-4 text-muted-foreground" aria-hidden />
              <span className="hidden truncate sm:inline">
                <SelectValue />
              </span>
            </SelectTrigger>
            <SelectContent>
              {SUPPORTED_LANGUAGES.map((entry) => (
                <SelectItem key={entry.code} value={entry.code}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {user || (!signedOut && loading) ? (
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">{copy.signOut}</span>
            </Button>
          ) : !signedOut ? null : (
            <Button asChild variant="secondary" size="sm">
              <Link to="/auth">{copy.signIn}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
