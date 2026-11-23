"use client";

import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { sb } from "@/lib/supabase";

const TABLE = { subject: "subjects", chapter: "chapters", topic: "topics" } as const;

export function SyllabusItem({ level, id, name, className, onChange }: { level: keyof typeof TABLE; id: string; name: string; className?: string; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className={`group inline-flex items-center gap-1 ${className ?? ""}`}>
      {editing ? (
        <>
          <input value={value} onChange={(e) => setValue(e.target.value)} className="h-7 rounded-md border border-line bg-surface px-2 text-sm" autoFocus />
          <button aria-label="Save" onClick={async () => {
            if (value.trim().length < 2) return setError("Too short");
            const { error } = await sb().from(TABLE[level]).update({ name: value.trim().slice(0, 80) }).eq("id", id);
            if (error) setError(error.message); else { setEditing(false); onChange(); }
          }} className="rounded p-1 text-success hover:bg-surface-2"><Check className="h-3.5 w-3.5" /></button>
          <button aria-label="Cancel" onClick={() => { setEditing(false); setValue(name); }} className="rounded p-1 text-muted hover:bg-surface-2"><X className="h-3.5 w-3.5" /></button>
        </>
      ) : (
        <>
          <span>{name}</span>
          <button aria-label={`Rename ${name}`} onClick={() => setEditing(true)} className="rounded p-1 text-subtle opacity-0 hover:bg-surface-2 hover:text-fg group-hover:opacity-100 focus:opacity-100"><Pencil className="h-3 w-3" /></button>
          <button aria-label={`Delete ${name}`} onClick={async () => {
            if (!confirm(`Delete “${name}”? This also removes everything inside it.`)) return;
            const { error } = await sb().from(TABLE[level]).delete().eq("id", id);
            if (error) setError(/foreign|violates/i.test(error.message) ? "Questions still use this item." : error.message); else onChange();
          }} className="rounded p-1 text-subtle opacity-0 hover:bg-danger-soft hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3 w-3" /></button>
        </>
      )}
      {error ? <span className="text-[11px] text-danger">{error}</span> : null}
    </span>
  );
}
