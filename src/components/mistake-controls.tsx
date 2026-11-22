"use client";

import { useState, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import { classifyMistakeAction, removeMistakeAction, saveMistakeNoteAction, setRevisedAction } from "@/actions/mistakes";
import { toggleBookmarkAction } from "@/actions/practice";
import { MISTAKE_CATEGORIES } from "@/lib/exams";
import { cn } from "@/lib/utils";

export function MistakeControls({ questionId, category, revised, note }: { questionId: string; category: string | null; revised: boolean; note: string | null }) {
  const [cat, setCat] = useState(category ?? "");
  const [isRevised, setRevised] = useState(revised);
  const [text, setText] = useState(note ?? "");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why did this go wrong?">
        {MISTAKE_CATEGORIES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={cat === m.value}
            title={m.hint}
            onClick={() => {
              const next = cat === m.value ? "" : m.value;
              setCat(next);
              start(() => classifyMistakeAction(questionId, next || null).then(() => {}));
            }}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs transition-colors",
              cat === m.value ? "border-primary bg-primary-soft text-primary dark:text-accent" : "border-line text-muted hover:border-line-strong hover:text-fg"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setSaved(false); }}
          onBlur={() => start(() => saveMistakeNoteAction(questionId, text).then((r) => setSaved(r.ok)))}
          placeholder="Add a note for future you…"
          maxLength={500}
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-xs focus:border-primary focus:outline-none"
          aria-label="Note"
        />
        {saved ? <span className="text-[11px] text-success">Saved</span> : null}
        <button
          type="button"
          onClick={() => { const v = !isRevised; setRevised(v); start(() => setRevisedAction(questionId, v).then(() => {})); }}
          className={cn("inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs", isRevised ? "border-success/50 bg-success-soft text-success" : "border-line text-muted hover:text-fg")}
          disabled={pending}
        >
          <Check className="h-3.5 w-3.5" /> {isRevised ? "Revised" : "Mark revised"}
        </button>
        <button
          type="button"
          aria-label="Remove from mistake book"
          title="Remove from mistake book"
          onClick={() => start(() => removeMistakeAction(questionId).then(() => {}))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function RemoveBookmarkButton({ questionId }: { questionId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => toggleBookmarkAction(questionId).then(() => {}))}
      className="text-xs text-muted hover:text-danger"
    >
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}
