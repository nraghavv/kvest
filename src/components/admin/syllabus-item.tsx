"use client";

import { useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { deleteSyllabusItemAction, renameSyllabusItemAction } from "@/actions/admin";

export function SyllabusItem({ level, id, name, className }: { level: "subject" | "chapter" | "topic"; id: string; name: string; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className={`group inline-flex items-center gap-1 ${className ?? ""}`}>
      {editing ? (
        <>
          <input value={value} onChange={(e) => setValue(e.target.value)} className="h-7 rounded-md border border-line bg-surface px-2 text-sm" autoFocus />
          <button aria-label="Save" disabled={pending} onClick={() => start(async () => { const r = await renameSyllabusItemAction(level, id, value); if (r.ok) setEditing(false); else setError(r.error ?? "Failed"); })} className="rounded p-1 text-success hover:bg-surface-2"><Check className="h-3.5 w-3.5" /></button>
          <button aria-label="Cancel" onClick={() => { setEditing(false); setValue(name); }} className="rounded p-1 text-muted hover:bg-surface-2"><X className="h-3.5 w-3.5" /></button>
        </>
      ) : (
        <>
          <span>{name}</span>
          <button aria-label={`Rename ${name}`} onClick={() => setEditing(true)} className="rounded p-1 text-subtle opacity-0 hover:bg-surface-2 hover:text-fg group-hover:opacity-100 focus:opacity-100"><Pencil className="h-3 w-3" /></button>
          <button aria-label={`Delete ${name}`} disabled={pending} onClick={() => { if (confirm(`Delete “${name}”? This also removes everything inside it.`)) start(async () => { const r = await deleteSyllabusItemAction(level, id); if (!r.ok) setError(r.error ?? "Failed"); }); }} className="rounded p-1 text-subtle opacity-0 hover:bg-danger-soft hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3 w-3" /></button>
        </>
      )}
      {error ? <span className="text-[11px] text-danger">{error}</span> : null}
    </span>
  );
}
