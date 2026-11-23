"use client";

import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { MISTAKE_CATEGORIES } from "@/lib/exams";
import { invalidateOverview } from "@/lib/overview";
import { sb } from "@/lib/supabase";
import { cn } from "@/lib/utils";

async function update(userId: string, questionId: string, patch: Record<string, unknown>) {
  const { error } = await sb().from("mistake_book").update(patch).eq("user_id", userId).eq("question_id", questionId);
  if (error) throw new Error(error.message);
  invalidateOverview();
}

export function MistakeControls({ userId, questionId, category, revised, note, onRemoved }: {
  userId: string; questionId: string; category: string | null; revised: boolean; note: string | null; onRemoved: () => void;
}) {
  const [cat, setCat] = useState(category ?? "");
  const [isRevised, setRevised] = useState(revised);
  const [text, setText] = useState(note ?? "");
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = (p: PromiseLike<unknown>) => Promise.resolve(p).catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why did this go wrong?">
        {MISTAKE_CATEGORIES.map((m) => (
          <button
            key={m.value} type="button" role="radio" aria-checked={cat === m.value} title={m.hint}
            onClick={() => {
              const next = cat === m.value ? "" : m.value;
              setCat(next);
              run(update(userId, questionId, { category: next || null }));
            }}
            className={cn("rounded-lg border px-2.5 py-1 text-xs transition-colors", cat === m.value ? "border-primary bg-primary-soft text-primary dark:text-accent" : "border-line text-muted hover:border-line-strong hover:text-fg")}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setSaved(false); }}
          onBlur={() => run(update(userId, questionId, { note: text.slice(0, 500) || null }).then(() => setSaved(true)))}
          placeholder="Add a note for future you…" maxLength={500} aria-label="Note"
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-xs focus:border-primary focus:outline-none"
        />
        {saved ? <span className="text-[11px] text-success">Saved</span> : null}
        <button
          type="button"
          onClick={() => { const v = !isRevised; setRevised(v); run(update(userId, questionId, { revised: v, revised_at: v ? new Date().toISOString() : null })); }}
          className={cn("inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs", isRevised ? "border-success/50 bg-success-soft text-success" : "border-line text-muted hover:text-fg")}
        >
          <Check className="h-3.5 w-3.5" /> {isRevised ? "Revised" : "Mark revised"}
        </button>
        <button
          type="button" aria-label="Remove from mistake book" title="Remove from mistake book"
          onClick={() => run(Promise.resolve(sb().from("mistake_book").delete().eq("user_id", userId).eq("question_id", questionId)).then(() => { invalidateOverview(); onRemoved(); }))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {err ? <p className="text-xs text-danger">{err}</p> : null}
    </div>
  );
}
