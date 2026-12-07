"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BarChart3, BookOpen, CalendarDays, Flame, LogOut, NotebookPen, PenLine, Plus, Settings, ShieldCheck, Timer } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { WavyProgress } from "@/components/ui/wave";
import { currentStreak, istDay } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { examLabel } from "@/lib/exams";
import { getDailyGoal } from "@/lib/goal";
import { getOverview } from "@/lib/overview";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Today", icon: CalendarDays },
  { href: "/practice", label: "Practice", icon: PenLine },
  { href: "/mocks", label: "Mocks", icon: Timer },
  { href: "/analytics", label: "Analyse", icon: BarChart3 },
  { href: "/mistakes", label: "Mistakes", icon: NotebookPen },
  { href: "/questions", label: "Library", icon: BookOpen },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/** Today's goal + streak chips. Reuses the cached overview, so it costs no extra requests. */
function TodayChips() {
  const [s, setS] = useState<{ pct: number; done: number; goal: number; streak: number } | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    let live = true;
    getOverview()
      .then((o) => {
        if (!live) return;
        const goal = getDailyGoal();
        const done = o.daily.find((d) => d.day === istDay(new Date()))?.attempted ?? 0;
        setS({ pct: Math.min(100, Math.round((done / goal) * 100)), done, goal, streak: currentStreak(o.daily.filter((d) => d.attempted > 0).map((d) => d.day)) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pathname]);
  if (!s) return <span className="h-8" />;
  return (
    <div className="flex items-center gap-2">
      <span className="chip h-8 border-transparent bg-ink-800 px-3 text-[12px] text-white" title={`${s.done} of ${s.goal} questions today`}>
        <span className="num font-bold">{s.pct}%</span>
        <WavyProgress value={s.pct} className="h-2 w-12" waves={4} />
      </span>
      <span className="chip h-8 border-transparent bg-ink-800 px-3 text-[12px] text-white" title="Practice streak">
        <Flame size={13} className="text-amber-300" /> {s.streak} day{s.streak === 1 ? "" : "s"}
      </span>
    </div>
  );
}

function AccountMenu() {
  const { profile, signOut, isAdmin } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  if (!profile) return null;
  const initial = (profile.display_name || profile.username || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Account"
        className="grid size-9 place-items-center rounded-full bg-navy text-sm font-bold text-white ring-1 ring-navy-400/40 transition hover:ring-navy-300"
      >
        {initial}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-60 rounded-3xl bg-ink-800 p-2 shadow-2xl shadow-black/60 ring-1 ring-ink-600 animate-rise">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">{profile.display_name}</p>
            <p className="truncate text-xs text-muted">{examLabel(profile.target_exam)}</p>
          </div>
          <Link href="/settings/" onClick={() => setOpen(false)} className="flex h-10 items-center gap-3 rounded-full px-3 text-sm text-fg hover:bg-white/5">
            <Settings size={16} className="text-mute" /> Profile & settings
          </Link>
          <Link href="/questions/" onClick={() => setOpen(false)} className="flex h-10 items-center gap-3 rounded-full px-3 text-sm text-fg hover:bg-white/5 lg:hidden">
            <BookOpen size={16} className="text-mute" /> Question library
          </Link>
          {isAdmin ? (
            <Link href="/admin/" onClick={() => setOpen(false)} className="flex h-10 items-center gap-3 rounded-full px-3 text-sm text-fg hover:bg-white/5 lg:hidden">
              <ShieldCheck size={16} className="text-mute" /> Admin
            </Link>
          ) : null}
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.replace("/");
            }}
            className="flex h-10 w-full items-center gap-3 rounded-full px-3 text-sm text-inf-300 hover:bg-inf/10"
          >
            <LogOut size={16} /> Log out
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** App shell: navigation rail on desktop, bottom navigation bar on phones, slim top bar everywhere. */
export function AppShell({ isAdmin, children }: { isAdmin: boolean; footer?: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile } = useAuth();
  const items = isAdmin ? [...NAV, { href: "/admin", label: "Admin", icon: ShieldCheck }] : NAV;

  return (
    <div className="min-h-dvh pb-20 lg:pb-0 lg:pl-[88px]">
      {/* Rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col items-center gap-6 bg-ink-900 py-5 lg:flex">
        <Link href="/dashboard/" aria-label="Kvest home" className="transition-transform hover:-rotate-6">
          <LogoMark className="h-9 w-9" />
        </Link>
        <Link href="/practice/" className="fab" aria-label="New practice session" title="New practice session">
          <Plus size={24} strokeWidth={2.5} />
        </Link>
        <nav className="flex flex-col gap-3">
          {items.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link key={href} href={href + "/"} prefetch={false} aria-current={active ? "page" : undefined} className="rail-item">
                <span className="rail-ind">
                  <Icon size={20} strokeWidth={active ? 2.4 : 2} className="relative" />
                </span>
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/" aria-label="Kvest home" className="lg:hidden">
              <LogoMark className="h-8 w-8" />
            </Link>
            <TodayChips />
          </div>
          <div className="flex items-center gap-2">
            {profile ? (
              <Link href="/settings/" className="chip hidden h-8 border-transparent bg-ink-800 px-3 text-[12px] text-white hover:bg-ink-700 sm:inline-flex">
                {examLabel(profile.target_exam)}
              </Link>
            ) : null}
            <span className="hidden items-center pl-2 pr-1 font-display text-[17px] font-extrabold tracking-[-0.03em] text-white sm:inline-flex">
              kvest<span className="text-inf">.</span>
            </span>
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="fade-up mx-auto w-full max-w-[1280px] px-4 pb-10 pt-2 sm:px-6 lg:px-10">{children}</main>

      {/* Bottom navigation (phones) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-ink-900/95 px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur lg:hidden">
        {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href + "/"} prefetch={false} aria-current={active ? "page" : undefined} className={cn("rail-item text-[11px]")}>
              <span className="rail-ind h-8 w-14">
                <Icon size={19} strokeWidth={active ? 2.4 : 2} className="relative" />
              </span>
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
