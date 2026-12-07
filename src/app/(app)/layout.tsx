"use client";

import { AppShell } from "@/components/app/sidebar";
import { RequireAuth } from "@/lib/auth-context";

function Shell({ children }: { children: React.ReactNode }) {
  return <AppShell variant="student">{children}</AppShell>;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <Shell>{children}</Shell>
    </RequireAuth>
  );
}
