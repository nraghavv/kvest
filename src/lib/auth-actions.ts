"use client";

import { z } from "zod";
import { sb } from "@/lib/supabase";

/**
 * Students sign up with their own email OR a username, plus a password.
 * No confirmation and no emails are ever sent ("Confirm email" is off in Supabase).
 * Supabase Auth needs an email per account, so username accounts get an internal one.
 * NEVER change this domain once students exist (see migration 0007).
 */
export const LOGIN_DOMAIN = "users.kvest-ochre.vercel.app";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(20, "Username can be at most 20 characters")
  .regex(/^[a-z0-9_]+$/, "Use only letters, numbers and _");

const realEmail = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long");

export function usernameToEmail(username: string) {
  return `${username}@${LOGIN_DOMAIN}`;
}

/** The username part of an internal login email, or null for a real email address. */
export function usernameFromEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  return email.toLowerCase().endsWith(`@${LOGIN_DOMAIN}`) ? email.split("@")[0] : null;
}

export function safeNext(v: string | null | undefined) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export async function signIn(fd: FormData) {
  const raw = String(fd.get("username") ?? "").trim();
  const p = password.safeParse(fd.get("password"));
  if (!raw) throw new Error("Enter your email or username");
  if (!p.success) throw new Error("Incorrect email/username or password.");
  // Older accounts made with a real email can still log in with it.
  let email: string;
  if (raw.includes("@")) {
    email = raw.toLowerCase();
  } else {
    const u = usernameSchema.safeParse(raw);
    if (!u.success) throw new Error("Incorrect email/username or password.");
    email = usernameToEmail(u.data);
  }
  const { error } = await sb().auth.signInWithPassword({ email, password: p.data });
  if (error) {
    if (/confirm/i.test(error.message)) {
      throw new Error("Sign-in is blocked by email confirmation. The admin needs to turn off “Confirm email” in Supabase.");
    }
    throw new Error("Incorrect email/username or password.");
  }
}

export async function signUp(fd: FormData): Promise<void> {
  const name = z.string().trim().min(1, "Tell us what to call you").max(60).safeParse(fd.get("displayName"));
  const id = String(fd.get("login") ?? "").trim();
  const p = password.safeParse(fd.get("password"));
  if (!name.success) throw new Error(name.error.issues[0].message);
  if (!id) throw new Error("Enter your email or pick a username");
  if (!p.success) throw new Error(p.error.issues[0].message);
  if (fd.get("password") !== fd.get("confirm")) throw new Error("Passwords do not match");

  const isEmail = id.includes("@");
  let email: string;
  let username: string | null = null;
  if (isEmail) {
    const e = realEmail.safeParse(id);
    if (!e.success) throw new Error(e.error.issues[0].message);
    email = e.data;
  } else {
    const u = usernameSchema.safeParse(id);
    if (!u.success) throw new Error(u.error.issues[0].message);
    username = u.data;
    const { data: free } = await sb().rpc("username_available", { p_username: username });
    if (free === false) throw new Error("That username is taken. Try another.");
    email = usernameToEmail(username);
  }

  const taken = isEmail ? "An account with this email already exists. Try logging in." : "That username is taken. Try another.";
  const { data, error } = await sb().auth.signUp({
    email,
    password: p.data,
    options: { data: { display_name: name.data, ...(username ? { username } : {}) } },
  });
  if (error) {
    if (/registered|exists/i.test(error.message)) throw new Error(taken);
    if (/rate/i.test(error.message)) throw new Error("Too many sign-ups right now. Please try again in a few minutes.");
    throw new Error(error.message);
  }
  if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error(taken);
  if (!data.session) {
    // Happens only if "Confirm email" is still on in Supabase.
    throw new Error("Account created, but Supabase is still asking for email confirmation. The admin needs to turn off “Confirm email”.");
  }
}

/** Change password while logged in. */
export async function updatePassword(fd: FormData) {
  const p = password.safeParse(fd.get("password"));
  if (!p.success) throw new Error(p.error.issues[0].message);
  if (fd.get("password") !== fd.get("confirm")) throw new Error("Passwords do not match");
  const { data } = await sb().auth.getSession();
  if (!data.session) throw new Error("Please log in again first.");
  const { error } = await sb().auth.updateUser({ password: p.data });
  if (error) throw new Error(error.message);
}
