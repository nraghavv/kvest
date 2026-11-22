"use client";

import { useState, useTransition } from "react";
import { Eye } from "lucide-react";
import { revealSolutionAction } from "@/actions/practice";
import { Button } from "@/components/ui/button";
import { Html } from "@/components/html";

export function RevealSolution({ questionId }: { questionId: string }) {
  const [state, setState] = useState<{ html?: string; answer?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  if (state?.html !== undefined || state?.answer) {
    return (
      <div className="animate-rise rounded-2xl border border-line bg-surface p-5">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-subtle">Answer: <span className="text-fg">{state.answer}</span></p>
        {state.html ? <Html html={state.html} className="text-sm" /> : <p className="text-sm text-muted">No written solution yet.</p>}
      </div>
    );
  }
  return (
    <div>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await revealSolutionAction(questionId);
            setState(r.ok ? { html: r.solutionHtml ?? "", answer: r.correctText } : { error: r.error });
          })
        }
      >
        <Eye className="h-4 w-4" /> {pending ? "Loading…" : "View solution"}
      </Button>
      {state?.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
    </div>
  );
}
