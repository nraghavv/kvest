"use client";

import { AppShell } from "@/components/app/sidebar";
import { RequireAuth } from "@/lib/auth-context";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth admin onboarding={false}>
      <AppShell variant="admin">{children}</AppShell>
    </RequireAuth>
  );
}
