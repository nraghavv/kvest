"use client";
import { useState, useTransition } from "react";
import { setMockPublishedAction } from "@/actions/admin";

export function PublishToggle({ id, published }: { id: string; published: boolean }) {
  const [on, setOn] = useState(published);
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(async () => { const r = await setMockPublishedAction(id, !on); if (r.ok) setOn(!on); })}
      className={`rounded-lg px-2.5 py-1 text-xs ${on ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}
    >
      {pending ? "…" : on ? "Published" : "Unpublished"}
    </button>
  );
}
