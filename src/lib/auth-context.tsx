"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, sb } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

interface AuthState {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>({
  ready: false,
  session: null,
  profile: null,
  isAdmin: false,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      setIsAdmin(false);
      return;
    }
    const [{ data: p }, { data: role }] = await Promise.all([
      sb().from("profiles").select("*").eq("id", s.user.id).maybeSingle(),
      sb().from("admin_roles").select("role").eq("user_id", s.user.id).maybeSingle(),
    ]);
    setProfile((p as Profile) ?? null);
    setIsAdmin(Boolean(role));
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setReady(true);
      return;
    }
    let active = true;
    sb()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        await loadProfile(data.session).catch(() => {});
        setReady(true);
      });
    const { data: sub } = sb().auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") loadProfile(s).catch(() => {});
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value: AuthState = {
    ready,
    session,
    profile,
    isAdmin,
    refreshProfile: () => loadProfile(session),
    signOut: async () => {
      await sb().auth.signOut();
      try {
        sessionStorage.clear();
      } catch {}
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

export function FullPageSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

/** Client-side route guard. Data access itself is protected by RLS in the database. */
export function RequireAuth({ children, onboarding = true, admin = false }: { children: React.ReactNode; onboarding?: boolean; admin?: boolean }) {
  const { ready, session, profile, isAdmin } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const needsOnboarding = onboarding && profile !== null && (!profile.onboarded || !profile.target_exam);
  useEffect(() => {
    if (!isConfigured) {
      router.replace("/setup");
      return;
    }
    if (!ready) return;
    if (!session) {
      const next = typeof window !== "undefined" ? window.location.pathname + window.location.search : path;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    } else if (needsOnboarding) router.replace("/onboarding");
    else if (admin && profile && !isAdmin) router.replace("/dashboard");
  }, [ready, session, needsOnboarding, admin, isAdmin, profile, router, path]);
  if (!ready || !session || !profile || needsOnboarding || (admin && !isAdmin)) return <FullPageSpinner />;
  return <>{children}</>;
}
