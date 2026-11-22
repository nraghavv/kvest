"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteQuestionAction, setQuestionStatusAction } from "@/actions/admin";

export function QuestionRowActions({ id, status }: { id: string; status: "draft" | "review" | "published" }) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1.5">
      <select
        aria-label="Status"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value as typeof status;
          setValue(v);
          start(async () => {
            const r = await setQuestionStatusAction(id, v);
            if (!r.ok) setError(r.error ?? "Failed");
          });
        }}
        className="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
      >
        <option value="draft">Draft</option>
        <option value="review">In review</option>
        <option value="published">Published</option>
      </select>
      {confirm ? (
        <button
          className="h-8 rounded-lg bg-danger-soft px-2 text-xs text-danger"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await deleteQuestionAction(id);
              if (!r.ok) setError(r.error ?? "Failed");
              setConfirm(false);
            })
          }
        >
          Confirm delete
        </button>
      ) : (
        <button aria-label="Delete question" onClick={() => setConfirm(true)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      {error ? <span className="max-w-48 text-[11px] text-danger">{error}</span> : null}
    </div>
  );
}
