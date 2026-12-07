"use client";

import { AppShell } from "@/components/app/sidebar";
import { RequireAuth, useAuth } from "@/lib/auth-context";

function Shell({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  return (
    <AppShell isAdmin={isAdmin}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <Shell>{children}</Shell>
    </RequireAuth>
  );
}
