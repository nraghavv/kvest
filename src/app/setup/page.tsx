import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { isSupabaseConfigured, supabaseServiceKey } from "@/lib/env";
import { CheckCircle2, Circle } from "lucide-react";

export const metadata: Metadata = { title: "Setup" };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  const checks = [
    { ok: isSupabaseConfigured(), label: "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY" },
    { ok: Boolean(supabaseServiceKey()), label: "SUPABASE_SERVICE_ROLE_KEY (server-side answer evaluation)" },
  ];
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <Logo />
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">Finish setting up Kvest</h1>
      <p className="mt-2 text-muted">
        Kvest stores accounts, questions and attempts in Supabase. Connect a Supabase project to this deployment to turn on
        sign-up, practice and mock tests.
      </p>
      <ul className="mt-8 space-y-3">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
            {c.ok ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5 text-subtle" />}
            <span className="font-mono text-[13px]">{c.label}</span>
          </li>
        ))}
      </ul>
      <ol className="mt-8 list-decimal space-y-2 pl-5 text-sm text-muted">
        <li>In Vercel, open the project → Storage → Create Database → Supabase (free plan), and connect it to this project. This adds the environment variables automatically.</li>
        <li>Redeploy. The build applies the database migrations and sample questions automatically.</li>
        <li>In Supabase → Authentication → URL Configuration, set the Site URL to this site and add <code>/auth/callback</code> to the redirect URLs.</li>
        <li>Optional: set <code>ADMIN_EMAILS</code> to your email to unlock the content manager.</li>
      </ol>
    </main>
  );
}
