import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** Remembers a successful sign-in for 24 hours so transient session gaps never bounce the user to /auth. */
const GRACE_KEY = "genindian.signed-in-until";
const GRACE_MS = 24 * 60 * 60 * 1000;

function graceActive(): boolean {
  if (typeof window === "undefined") return false;
  const raw = window.localStorage.getItem(GRACE_KEY);
  if (!raw) return false;
  const until = Number(raw);
  if (!Number.isFinite(until) || until < Date.now()) {
    window.localStorage.removeItem(GRACE_KEY);
    return false;
  }
  return true;
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (nextSession) {
        window.localStorage.setItem(GRACE_KEY, String(Date.now() + GRACE_MS));
        setSignedOut(false);
        return;
      }
      // Only an explicit sign-out ends the session; refresh hiccups keep the 24 h grace.
      if (event === "SIGNED_OUT") {
        window.localStorage.removeItem(GRACE_KEY);
        setSignedOut(true);
      } else {
        setSignedOut(!graceActive());
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
      if (data.session) {
        window.localStorage.setItem(GRACE_KEY, String(Date.now() + GRACE_MS));
        setSignedOut(false);
      } else {
        // No session means no bearer token for protected calls, so the grace
        // period cannot keep the user on data-backed pages.
        window.localStorage.removeItem(GRACE_KEY);
        setSignedOut(true);
      }
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
    window.localStorage.removeItem(GRACE_KEY);
    setSignedOut(true);
    await supabase.auth.signOut();
  }, []);

  return {
    session,
    user: (session?.user ?? null) as User | null,
    loading,
    /** True only when we are sure there is no session and no 24 h grace left. */
    signedOut,
    signOut,
  };
}