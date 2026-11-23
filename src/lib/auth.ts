import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured, supabaseServiceKey } from "@/lib/env";
import type { Profile } from "@/lib/types";

export interface AuthUser {
  id: string;
  email: string | null;
}

/**
 * The signed-in user, from verified JWT claims. With Supabase's asymmetric signing
 * keys this is checked locally (no network round trip per request).
 */
export const getUser = cache(async (): Promise<AuthUser | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? null };
});

export async function requireUser() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (data) return data as Profile;
  // Trigger may not have run (e.g. user created before migrations) — create it.
  if (supabaseServiceKey()) {
    const admin = createAdminClient();
    const { data: created } = await admin
      .from("profiles")
      .upsert({ id: user.id, email: user.email, display_name: user.email?.split("@")[0] ?? "Student" })
      .select("*")
      .single();
    return (created as Profile) ?? null;
  }
  return null;
});

/** Signed-in user with a completed profile; otherwise redirect to login/onboarding. */
export async function requireStudent() {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile || !profile.onboarded || !profile.target_exam) redirect("/onboarding");
  return { user, profile };
}

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const isContentAdmin = cache(async (): Promise<boolean> => {
  const user = await getUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (data) return true;
  // Bootstrap from ADMIN_EMAILS
  if (user.email && adminEmails().includes(user.email.toLowerCase()) && supabaseServiceKey()) {
    const admin = createAdminClient();
    await admin.from("admin_roles").upsert({ user_id: user.id, role: "admin" });
    return true;
  }
  return false;
});

export async function requireAdmin() {
  const user = await requireUser();
  if (!(await isContentAdmin())) redirect("/dashboard");
  return user;
}
