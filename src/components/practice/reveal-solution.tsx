"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Html } from "@/components/html";
import { api, formatKey } from "@/lib/api";
import { renderMath } from "@/lib/render-math";

export function RevealSolution({ questionId, qtype }: { questionId: string; qtype: string }) {
  const [state, setState] = useState<{ html?: string; answer?: string; error?: string } | null>(null);
  const [pending, setPending] = useState(false);
  if (state?.answer !== undefined) {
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
        onClick={async () => {
          setPending(true);
          try {
            const s = await api.solution(questionId);
            setState({ html: renderMath(s.sol ?? ""), answer: formatKey(qtype, s) });
          } catch (e) {
            setState({ error: e instanceof Error ? e.message : String(e) });
          } finally {
            setPending(false);
          }
        }}
      >
        <Eye className="h-4 w-4" /> {pending ? "Loading…" : "View solution"}
      </Button>
      {state?.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
    </div>
  );
}
