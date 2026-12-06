"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, BookOpen, GraduationCap, LayoutDashboard, NotebookPen, PenLine, Settings, ShieldCheck, Timer } from "lucide-react";
import { Logo } from "@/components/logo";
import { examLabel } from "@/lib/exams";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/questions", label: "Question Bank", icon: BookOpen },
  { href: "/practice", label: "Practice Arena", icon: PenLine },
  { href: "/mocks", label: "Mock Tests", icon: Timer },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/mistakes", label: "Mistake Book", icon: NotebookPen },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

function NavLinks({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const items = isAdmin ? [...NAV, { href: "/admin", label: "Content manager", icon: ShieldCheck }] : NAV;
  return (
    <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn("nav-pill", active && "is-active", href === "/admin" && "mt-3")}
          >
            <Icon size={17} className={cn("shrink-0", active && "text-inf")} />
            <span className="flex-1 truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SideContent({ isAdmin, footer, onClose }: { isAdmin: boolean; footer: React.ReactNode; onClose?: () => void }) {
  const { profile } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <Logo href="/dashboard" />
        {onClose ? (
          <button className="icon-btn size-10" onClick={onClose} aria-label="Close menu" aria-expanded="true">
            <span className="icon-btn__dot" />
          </button>
        ) : null}
      </div>
      {profile ? (
        <div className="mb-3 px-5">
          <span className="chip border-inf/30 bg-inf/10 text-inf-300">
            <GraduationCap size={11} /> {examLabel(profile.target_exam)} · Student
          </span>
        </div>
      ) : null}
      <NavLinks isAdmin={isAdmin} />
      <div className="m-3">{footer}</div>
    </div>
  );
}

/** Quanta-style app shell: fixed sidebar on desktop, slide-in drawer + sticky header on mobile. */
export function AppShell({ isAdmin, footer, children }: { isAdmin: boolean; footer: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-ink-600/60 bg-ink-900/90 lg:block">
        <SideContent isAdmin={isAdmin} footer={footer} />
      </aside>
      {open ? <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fade lg:hidden" onClick={() => setOpen(false)} /> : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 border-r border-ink-600 bg-ink-900 transition-transform duration-300 [transition-timing-function:var(--ease-ink)] lg:hidden",
          open ? "translate-x-0" : "-translate-x-full"
        )}
        aria-hidden={!open}
      >
        <SideContent isAdmin={isAdmin} footer={footer} onClose={() => setOpen(false)} />
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-ink-600/60 bg-ink-950/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="icon-btn size-10">
          <span className="icon-btn__dot" />
        </button>
        <Logo href="/dashboard" compact />
        <span className="size-10" />
      </header>
      <main className="fade-up mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 sm:py-10 lg:px-10">{children}</main>
    </div>
  );
}
