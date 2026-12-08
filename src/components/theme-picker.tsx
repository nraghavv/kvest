"use client";

import { Check } from "lucide-react";
import { THEMES, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Theme cards with a mini preview of each theme. Saved on this device only. */
export function ThemePicker() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => {
        const on = theme === t.id;
        const [bg, mid, accent] = t.swatch;
        const light = t.id === "nta";
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setTheme(t.id)}
            className={cn(
              "group flex items-center gap-3 rounded-3xl border p-2.5 text-left transition",
              on ? "border-[var(--primary)] bg-[var(--primary-soft)]" : "border-line hover:border-line-strong"
            )}
          >
            {/* mini preview */}
            <span className="relative h-16 w-24 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/10" style={{ background: bg }}>
              <span className="absolute inset-y-0 left-0 w-4" style={{ background: light ? "#ffffff" : mid, opacity: light ? 1 : 0.7 }} />
              <span className="absolute left-6 right-2 top-2 h-5 rounded-md" style={{ background: light ? "#091953" : `linear-gradient(120deg, ${mid}, ${bg})` }} />
              <span className="absolute bottom-2 left-6 h-4 w-7 rounded-md" style={{ background: light ? "#ffffff" : mid, boxShadow: light ? "0 0 0 1px #e2e7f0" : undefined }} />
              <span className="absolute bottom-2 left-[3.6rem] h-4 w-7 rounded-full" style={{ background: accent }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[14px] font-bold text-white">
                {t.name}
                {t.id === "kvest" ? <span className="chip border-line px-2 py-0.5 text-[10px] text-muted">Default</span> : null}
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-muted">{t.blurb}</span>
            </span>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-[var(--primary)] text-onfill" : "border border-line-strong")}>
              {on ? <Check size={14} strokeWidth={3} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
