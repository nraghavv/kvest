"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { Logo } from "@/components/logo";
import { isConfigured } from "@/lib/supabase";

export default function SetupPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <Logo />
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">Finish setting up Kvest</h1>
      <p className="mt-2 text-muted">
        Kvest stores accounts and progress in Supabase (free plan). Connect a Supabase project to this deployment to turn on
        sign-up, practice and mock tests.
      </p>
      <div className="mt-8 flex items-center gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
        {isConfigured ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5 text-subtle" />}
        <span className="font-mono text-[13px]">NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY</span>
      </div>
      <ol className="mt-8 list-decimal space-y-2 pl-5 text-sm text-muted">
        <li>In Vercel, open the project → Storage → Create Database → Supabase (free plan), and connect it to this project.</li>
        <li>In Supabase → Authentication → Sign In / Providers → Email, turn off “Confirm email” so students can sign up without an email service.</li>
        <li>Redeploy. The build sets up the database and publishes the question bank.</li>
      </ol>
    </main>
  );
}
