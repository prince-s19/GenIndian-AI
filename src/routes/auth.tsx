import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Phone, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { requestTelegramOtp, verifyTelegramOtp } from "@/lib/otp.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { z } from "zod";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ next: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in — GenIndian AI" },
      {
        name: "description",
        content:
          "Sign in with your mobile number to save your conversation, audio guides and WhatsApp delivery on GenIndian AI.",
      },
      { property: "og:title", content: "Sign in — GenIndian AI" },
      {
        property: "og:description",
        content: "Sign in with your mobile number to use the GenIndian AI voice assistant.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const { user, loading } = useAuth();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [stage, setStage] = useState<"phone" | "otp">("phone");
  const [pendingAction, setPendingAction] = useState<"send" | "verify" | "demo" | null>(null);
  const [token, setToken] = useState("");
  const [botUrl, setBotUrl] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const redirectingRef = useRef(false);
  const verifiedCodeRef = useRef("");
  const requestOtpFn = useServerFn(requestTelegramOtp);
  const verifyOtpFn = useServerFn(verifyTelegramOtp);

  // Only same-origin relative paths are honoured as a post-login destination.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  const goOn = useCallback(() => {
    if (redirectingRef.current) return;
    redirectingRef.current = true;
    if (safeNext) {
      window.location.replace(safeNext);
      return;
    }
    void navigate({ to: "/assist", search: { lang: "en-IN" }, replace: true });
  }, [navigate, safeNext]);

  useEffect(() => {
    if (!loading && user) goOn();
  }, [goOn, loading, user]);

  // Ticks the resend cooldown down to zero.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const normalised = phone.startsWith("+") ? phone : `+91${phone.replace(/\D/g, "")}`;

  async function sendOtp(resend = false) {
    if (pendingAction || cooldown > 0) return;
    setPendingAction("send");
    setSendError(null);
    setVerifyError(null);
    try {
      const result = await Promise.race([
        requestOtpFn({ data: { phone: normalised } }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("The request timed out. Please try again.")), 8_000),
        ),
      ]);
      if (!result.sent) {
        setSendError(result.error);
        toast.error(result.error);
        return;
      }
      setToken(result.token);
      setBotUrl(result.botUrl);
      setOtp("");
      setStage("otp");
      setCooldown(30);
      const opened = window.open(result.botUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        setSendError("Telegram could not open automatically — use the link below, then press Start.");
      }
      toast.success(
        resend
          ? `New code on the way — press Start in Telegram (@${result.botUsername}).`
          : `Tap Start in Telegram (@${result.botUsername}) to get your code.`,
      );
    } catch (error) {
      console.error("[auth] telegram otp request failed", error);
      const message =
        error instanceof Error && error.message
          ? `Could not start Telegram login: ${error.message}`
          : "Could not start Telegram login. Please check your connection and try again.";
      setSendError(message);
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  }

  async function verifyOtp() {
    if (pendingAction || otp.length !== 6 || verifiedCodeRef.current === otp) return;
    verifiedCodeRef.current = otp;
    setPendingAction("verify");
    setVerifyError(null);
    try {
      const result = await Promise.race([
        verifyOtpFn({ data: { token, code: otp } }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Verification timed out. Please try again.")), 8_000),
        ),
      ]);
      if (!result.verified) {
        verifiedCodeRef.current = "";
        setVerifyError(result.error);
        toast.error(result.error);
        return;
      }
      const signIn = await Promise.race([
        supabase.auth.signInWithPassword({
          email: result.email,
          password: result.password,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Sign-in timed out. Please try again.")), 8_000),
        ),
      ]);
      if (signIn.error) {
        verifiedCodeRef.current = "";
        setVerifyError(signIn.error.message);
        toast.error(signIn.error.message);
        return;
      }
      goOn();
    } catch (error) {
      verifiedCodeRef.current = "";
      const message = error instanceof Error ? error.message : "Could not sign you in. Please try again.";
      setVerifyError(message);
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  }

  async function demoSignIn() {
    if (pendingAction) return;
    setPendingAction("demo");
    const email = `demo+${crypto.randomUUID().slice(0, 8)}@genindian.test`;
    const password = crypto.randomUUID();
    const { error } = await supabase.auth.signUp({ email, password });
    setPendingAction(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    goOn();
  }

  return (
    <main className="paper-grid flex min-h-screen items-center justify-center px-5 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Sign in to GenIndian AI</CardTitle>
          <CardDescription>
            Enter your mobile number and we will send your login code to the GenIndian AI Telegram
            bot.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {stage === "phone" ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void sendOtp(false);
              }}
            >
              <Label htmlFor="phone">Mobile number</Label>
              <div className="flex items-center gap-2">
                <Phone className="size-5 text-muted-foreground" aria-hidden />
                <Input
                  id="phone"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="h-12 text-lg"
                />
              </div>
              <Button
                type="submit"
                className="h-12 w-full text-base"
                disabled={pendingAction !== null || phone.replace(/\D/g, "").length < 10}
              >
                {pendingAction === "send" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
                <Send className="size-5" aria-hidden />
                Send code to Telegram
              </Button>
              {sendError ? (
                <p role="alert" className="text-sm text-destructive">
                  {sendError}
                </p>
              ) : null}
            </form>
          ) : (
            <div className="space-y-3">
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void verifyOtp();
                }}
              >
                <Label htmlFor="otp">Enter the 6-digit code the Telegram bot sent you</Label>
                <Input
                  id="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  enterKeyHint="done"
                  maxLength={6}
                  value={otp}
                  onChange={(event) => {
                    verifiedCodeRef.current = "";
                    setVerifyError(null);
                    setOtp(event.target.value.replace(/\D/g, ""));
                  }}
                  className="h-12 text-center text-2xl tracking-[0.5em]"
                />
                <Button
                  type="submit"
                  className="h-12 w-full text-base"
                  disabled={pendingAction !== null || otp.length < 6}
                >
                  {pendingAction === "verify" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
                  {pendingAction === "verify" ? "Signing you in…" : "Verify and continue"}
                </Button>
              </form>
              {verifyError ? (
                <p role="alert" className="text-sm text-destructive">
                  {verifyError}
                </p>
              ) : null}
              <Button type="button" variant="ghost" className="w-full" onClick={() => setStage("phone")}>
                Change number
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={pendingAction !== null || cooldown > 0}
                onClick={() => void sendOtp(true)}
              >
                {pendingAction === "send" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Didn't get it? Resend code"}
              </Button>
              {sendError ? (
                <p role="alert" className="text-sm text-destructive">
                  {sendError}
                </p>
              ) : null}
              {botUrl ? (
                <a
                  className="block text-center text-xs text-muted-foreground underline"
                  href={botUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Telegram did not open? Tap here, then press Start.
                </a>
              ) : null}
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            OR
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            variant="secondary"
            className="h-12 w-full text-base"
            disabled={pendingAction !== null}
            onClick={() => void demoSignIn()}
          >
            <ShieldCheck className="size-5" aria-hidden />
            Continue in demo mode
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Demo mode creates a temporary account so judges can try the full flow without SMS.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}