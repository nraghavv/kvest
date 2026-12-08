"use client";

import { Check, X } from "lucide-react";
import { Html } from "@/components/html";
import { cn } from "@/lib/utils";
import type { QType, StudentResponse } from "@/lib/types";

export function AnswerInput({
  qtype,
  options,
  value,
  onChange,
  disabled,
  correctOptions,
  compact,
}: {
  qtype: QType;
  options: { label: string; html: string }[];
  value: StudentResponse;
  onChange: (v: StudentResponse) => void;
  disabled?: boolean;
  /** When provided, options are shown as evaluated. */
  correctOptions?: string[] | null;
  compact?: boolean;
}) {
  if (qtype === "numerical") {
    return (
      <div>
        <label htmlFor="numeric-answer" className="mb-1.5 block text-[13px] font-medium">Your answer</label>
        <input
          id="numeric-answer"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={value.numeric ?? ""}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9.\-eE+]/g, "").slice(0, 24);
            onChange(v ? { numeric: v } : {});
          }}
          placeholder="Enter a number"
          className="h-12 w-full max-w-xs rounded-xl border border-line bg-surface px-4 font-mono text-lg tabular focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-70"
        />
        <p className="mt-1.5 text-xs text-subtle">Numerical answer — integers or decimals.</p>
      </div>
    );
  }

  const chosen = new Set(value.options ?? []);
  const evaluated = Array.isArray(correctOptions);
  const correct = new Set(correctOptions ?? []);

  function toggle(label: string) {
    if (disabled) return;
    if (qtype === "single") {
      onChange(chosen.has(label) ? {} : { options: [label] });
    } else {
      const next = new Set(chosen);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      onChange(next.size ? { options: [...next].sort() } : {});
    }
  }

  return (
    <div role={qtype === "single" ? "radiogroup" : "group"} className={cn("flex flex-col", compact ? "gap-2" : "gap-2.5")}>
      {qtype === "multiple" ? <p className="text-xs text-muted">One or more options may be correct.</p> : null}
      {options.map((o) => {
        const isChosen = chosen.has(o.label);
        const isCorrect = correct.has(o.label);
        const state = evaluated ? (isCorrect ? "correct" : isChosen ? "wrong" : "idle") : isChosen ? "chosen" : "idle";
        return (
          <button
            type="button"
            key={o.label}
            role={qtype === "single" ? "radio" : "checkbox"}
            aria-checked={isChosen}
            disabled={disabled}
            onClick={() => toggle(o.label)}
            className={cn(
              "group flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] transition-all",
              state === "idle" && "border-line bg-surface hover:border-line-strong hover:bg-surface-2",
              state === "chosen" && "border-primary bg-primary-soft ring-1 ring-primary/30",
              state === "correct" && "border-success/60 bg-success-soft",
              state === "wrong" && "border-danger/60 bg-danger-soft",
              disabled && !evaluated && "opacity-70",
              disabled && "cursor-default"
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border font-mono text-xs font-semibold transition-colors",
                qtype === "single" ? "rounded-full" : "rounded-md",
                state === "idle" && "border-line-strong text-muted group-hover:text-fg",
                state === "chosen" && "border-primary bg-primary text-primary-fg",
                state === "correct" && "border-success bg-success text-onfill",
                state === "wrong" && "border-danger bg-danger text-onfill"
              )}
            >
              {state === "correct" ? <Check className="h-3.5 w-3.5" /> : state === "wrong" ? <X className="h-3.5 w-3.5" /> : o.label}
            </span>
            <Html html={o.html} className="min-w-0 flex-1" />
            {evaluated && isChosen ? <span className="ml-2 shrink-0 self-center text-[11px] text-muted">your choice</span> : null}
          </button>
        );
      })}
    </div>
  );
}
