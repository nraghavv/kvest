"use client";

import { MobileNav, Sidebar } from "@/components/app/sidebar";
import { UserFooter } from "@/components/app/user-footer";
import { RequireAuth, useAuth } from "@/lib/auth-context";

function Shell({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  const footer = <UserFooter />;
  return (
    <div className="flex min-h-dvh">
      <Sidebar isAdmin={isAdmin} footer={footer} />
      <div className="min-w-0 flex-1">
        <MobileNav isAdmin={isAdmin} footer={footer} />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <Shell>{children}</Shell>
    </RequireAuth>
  );
}
