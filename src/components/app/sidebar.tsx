"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Menu,
  NotebookPen,
  PenLine,
  Settings,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/questions", label: "Question Bank", icon: BookOpen },
  { href: "/practice", label: "Practice", icon: PenLine },
  { href: "/mocks", label: "Mock Tests", icon: Timer },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/mistakes", label: "Mistake Book", icon: NotebookPen },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

function NavLinks({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = isAdmin ? [...NAV, { href: "/admin", label: "Content manager", icon: ShieldCheck }] : NAV;
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            onClick={onNavigate}
            className={cn(
              "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-primary-soft font-medium text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              href === "/admin" && "mt-3"
            )}
          >
            {active ? <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-primary" /> : null}
            <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-primary dark:text-accent" : "text-subtle group-hover:text-fg")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ isAdmin, footer }: { isAdmin: boolean; footer: React.ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface/60 px-3 py-4 lg:flex">
      <div className="mb-6 flex items-center justify-between px-2">
        <Logo href="/dashboard" />
        <ThemeToggle />
      </div>
      <NavLinks isAdmin={isAdmin} />
      <div className="mt-auto">{footer}</div>
    </aside>
  );
}

export function MobileNav({ isAdmin, footer }: { isAdmin: boolean; footer: React.ReactNode }) {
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
    <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
      <Logo href="/dashboard" />
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-2">
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-50">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40 animate-fade" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 flex h-full w-72 flex-col border-l border-line bg-surface p-4 animate-rise">
            <div className="mb-6 flex items-center justify-between">
              <Logo href="/dashboard" />
              <button aria-label="Close menu" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-2">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavLinks isAdmin={isAdmin} onNavigate={() => setOpen(false)} />
            <div className="mt-auto">{footer}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
