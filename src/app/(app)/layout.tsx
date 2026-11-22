export const dynamic = "force-dynamic";

import { MobileNav, Sidebar } from "@/components/app/sidebar";
import { UserFooter } from "@/components/app/user-footer";
import { isContentAdmin, requireStudent } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireStudent();
  const admin = await isContentAdmin();
  const footer = <UserFooter profile={profile} />;
  return (
    <div className="flex min-h-dvh">
      <Sidebar isAdmin={admin} footer={footer} />
      <div className="min-w-0 flex-1">
        <MobileNav isAdmin={admin} footer={footer} />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
