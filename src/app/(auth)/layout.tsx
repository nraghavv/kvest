"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { isConfigured } from "@/lib/supabase";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,black,transparent)]" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-5 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm animate-rise">
          {!isConfigured ? (
            <div className="mb-4 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
              The backend is not configured yet. See <Link className="underline" href="/setup">setup</Link>.
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
  );
}
