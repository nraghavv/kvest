"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public values, inlined at build time (see next.config.ts).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

/** Browser Supabase client. Row Level Security and database functions enforce all access rules. */
export function sb(): SupabaseClient {
  if (!isConfigured) throw new Error("Kvest is not connected to its database yet. See /setup.");
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "kvest-auth" },
    });
  }
  return client;
}
