import * as React from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "text-slate-300 bg-slate-400/10 border-slate-400/20",
  primary: "text-inf-300 bg-inf/10 border-inf/30",
  blue: "text-navy-300 bg-navy-400/10 border-navy-400/25",
  success: "text-emerald-300 bg-emerald-400/10 border-emerald-400/25",
  danger: "text-inf-300 bg-inf-400/10 border-inf-400/30",
  warning: "text-amber-300 bg-amber-400/10 border-amber-400/25",
} as const;

const iconTones = {
  neutral: "text-slate-300 bg-slate-400/10",
  primary: "text-inf-300 bg-inf/10",
  blue: "text-navy-300 bg-navy-400/10",
  success: "text-emerald-300 bg-emerald-400/10",
  danger: "text-inf-300 bg-inf-400/10",
  warning: "text-amber-300 bg-amber-400/10",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn("chip", tones[tone], className)} {...props} />;
}

export function difficultyTone(d: string): Tone {
  return d === "easy" ? "success" : d === "medium" ? "warning" : "danger";
}

export function Progress({ value, className, tone = "primary" }: { value: number; className?: string; tone?: "primary" | "success" | "danger" | "warning" | "blue" }) {
  const color = { primary: "bg-inf", success: "bg-emerald-400", danger: "bg-inf-400", warning: "bg-amber-400", blue: "bg-navy-400" }[tone];
  const dot = { primary: "bg-inf", success: "bg-emerald-400", danger: "bg-inf-400", warning: "bg-amber-400", blue: "bg-navy-400" }[tone];
  const v = Math.max(0, Math.min(100, value));
  // Material-style linear indicator: active segment, gap, track, stop dot.
  return (
    <div className={cn("flex h-1.5 w-full items-center gap-1", className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      {v > 0 ? <div className={cn("h-full shrink-0 rounded-full transition-[width] duration-500", color)} style={{ width: `calc(${v}% - 2px)` }} /> : null}
      {v < 100 ? (
        <div className="relative h-full flex-1 rounded-full bg-ink-600">
          <span className={cn("absolute right-0.5 top-1/2 h-1 w-1 -translate-y-1/2 rounded-full", dot)} />
        </div>
      ) : null}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="label mb-2 text-inf-300">{eyebrow}</p> : null}
        <h1 className="h1">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("card relative overflow-hidden px-6 py-12 text-center", className)}>
      <div className="halftone pointer-events-none absolute -right-6 -top-6 h-32 w-32 text-ink-600 opacity-60 [mask-image:radial-gradient(circle,black,transparent_70%)]" />
      <div className="relative">
        {icon ? <div className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-ink-700 text-mute">{icon}</div> : null}
        <p className="text-sm font-semibold text-white">{title}</p>
        {description ? <p className="mx-auto mt-1 max-w-md text-sm text-muted">{description}</p> : null}
        {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "blue" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; tone?: Tone }) {
  return (
    <div className="card-hi p-5">
      <div className="flex items-center gap-2.5">
        {icon ? <span className={cn("grid h-8 w-8 place-items-center rounded-full [&_svg]:h-4 [&_svg]:w-4", iconTones[tone])}>{icon}</span> : null}
        <span className="label">{label}</span>
      </div>
      <div className="num mt-4 text-[32px] font-extrabold leading-none text-white">{value}</div>
      {hint ? <div className="mt-2 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line-strong bg-ink-800 px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}
