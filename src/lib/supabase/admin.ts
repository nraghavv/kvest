import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseServiceKey, supabaseUrl } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS — only use on the server, and only after the
 * caller's identity and permissions have been verified.
 */
export function createAdminClient() {
  const key = supabaseServiceKey();
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not configured. Kvest evaluates answers on the server and needs it."
    );
  }
  return createClient(supabaseUrl()!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
