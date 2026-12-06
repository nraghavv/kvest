"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { AdminNav } from "@/components/admin/admin-nav";
import { RequireAuth } from "@/lib/auth-context";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth admin onboarding={false}>
      <div className="min-h-dvh">
        <header className="sticky top-0 z-30 border-b border-ink-600/60 bg-ink-950/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-4 px-4">
            <Logo href="/admin/" compact />
            <span className="chip border-inf/30 bg-inf/10 text-inf-300">Content</span>
            <AdminNav />
            <div className="ml-auto flex items-center gap-1">
              <Link href="/dashboard/" className="btn btn-ghost hidden h-9 px-4 text-[13px] sm:inline-flex"><ArrowLeft className="h-4 w-4" /> Student app</Link>
            </div>
          </div>
        </header>
        <main className="fade-up mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      </div>
    </RequireAuth>
  );
}
