"use client";

import { z } from "zod";
import { sb } from "@/lib/supabase";

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long");

export function safeNext(v: string | null | undefined) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export async function signIn(fd: FormData) {
  const e = email.safeParse(fd.get("email"));
  const p = password.safeParse(fd.get("password"));
  if (!e.success) throw new Error(e.error.issues[0].message);
  if (!p.success) throw new Error(p.error.issues[0].message);
  const { error } = await sb().auth.signInWithPassword({ email: e.data, password: p.data });
  if (error) {
    if (/confirm/i.test(error.message)) throw new Error("Please confirm your email address first — check your inbox.");
    throw new Error("Incorrect email or password.");
  }
}

/** Returns true when the user is signed in straight away (email confirmation disabled). */
export async function signUp(fd: FormData): Promise<boolean> {
  const name = z.string().trim().min(1, "Tell us what to call you").max(60).safeParse(fd.get("displayName"));
  const e = email.safeParse(fd.get("email"));
  const p = password.safeParse(fd.get("password"));
  if (!name.success) throw new Error(name.error.issues[0].message);
  if (!e.success) throw new Error(e.error.issues[0].message);
  if (!p.success) throw new Error(p.error.issues[0].message);
  const { data, error } = await sb().auth.signUp({
    email: e.data,
    password: p.data,
    options: { data: { display_name: name.data }, emailRedirectTo: `${location.origin}/auth/callback/?next=/onboarding` },
  });
  if (error) {
    if (/registered|exists/i.test(error.message)) throw new Error("An account with this email already exists. Try logging in.");
    if (/rate/i.test(error.message)) throw new Error("Too many sign-ups right now. Please try again in a few minutes.");
    throw new Error(error.message);
  }
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists. Try logging in.");
  }
  return Boolean(data.session);
}

export async function requestReset(fd: FormData) {
  const e = email.safeParse(fd.get("email"));
  if (!e.success) throw new Error(e.error.issues[0].message);
  const { error } = await sb().auth.resetPasswordForEmail(e.data, { redirectTo: `${location.origin}/auth/callback/?next=/reset-password` });
  if (error && /rate/i.test(error.message)) throw new Error("Too many emails were sent recently. Please try again in a little while.");
  return "If an account exists for that email, a reset link is on its way.";
}

export async function updatePassword(fd: FormData) {
  const p = password.safeParse(fd.get("password"));
  if (!p.success) throw new Error(p.error.issues[0].message);
  if (fd.get("password") !== fd.get("confirm")) throw new Error("Passwords do not match");
  const { data } = await sb().auth.getSession();
  if (!data.session) throw new Error("Your reset link has expired. Request a new one.");
  const { error } = await sb().auth.updateUser({ password: p.data });
  if (error) throw new Error(error.message);
}
