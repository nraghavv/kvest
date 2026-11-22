"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl, supabaseServiceKey } from "@/lib/env";

export type FormState = { error?: string; message?: string } | undefined;

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long"),
});

function safeNext(next: FormDataEntryValue | null): string {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (/confirm/i.test(error.message)) return { error: "Please confirm your email address first — check your inbox." };
    return { error: "Incorrect email or password." };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUpAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = credentials
    .extend({ displayName: z.string().trim().min(1, "Tell us what to call you").max(60) })
    .safeParse({ email: formData.get("email"), password: formData.get("password"), displayName: formData.get("displayName") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, displayName } = parsed.data;
  const supabase = await createClient();

  const requireConfirmation = process.env.REQUIRE_EMAIL_CONFIRMATION === "true" || !supabaseServiceKey();

  if (requireConfirmation) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName }, emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` },
    });
    if (error) return { error: error.message };
    if (data.session) redirect("/onboarding");
    return { message: "Check your email to confirm your account, then log in." };
  }

  // Default: create a confirmed account on the server so sign-up works without a paid email provider.
  const admin = createAdminClient();
  const { error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });
  if (createError) {
    if (/already|registered|exists/i.test(createError.message)) return { error: "An account with this email already exists. Try logging in." };
    return { error: createError.message };
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Account created, but signing in failed. Please log in." };
  redirect("/onboarding");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "Enter a valid email address" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error && /rate/i.test(error.message)) return { error: "Too many emails were sent recently. Please try again in a little while." };
  // Do not reveal whether the account exists.
  return { message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const password = z.string().min(8, "Password must be at least 8 characters").max(72).safeParse(formData.get("password"));
  if (!password.success) return { error: password.error.issues[0].message };
  if (formData.get("password") !== formData.get("confirm")) return { error: "Passwords do not match" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: error.message };
  redirect("/dashboard?passwordUpdated=1");
}
