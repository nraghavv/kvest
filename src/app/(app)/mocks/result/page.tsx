"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, MinusCircle, NotebookPen, Target, XCircle } from "lucide-react";
import { Html } from "@/components/html";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Progress, StatCard } from "@/components/ui/misc";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api, formatKey, type KeyInfo } from "@/lib/api";
import { formatDuration, pct } from "@/lib/analytics";
import { loadRendered } from "@/lib/content";
import { renderMath } from "@/lib/render-math";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";
import type { StudentResponse } from "@/lib/types";

interface SectionSummary { key: string; label: string; total: number; correct: number; incorrect: number; unattempted: number; score: number; max: number }

function Result() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const [filter, setFilter] = useState("all");
  const [solutions, setSolutions] = useState<Record<string, string>>({});
  const { data, error, loading } = useAsync(async () => {
    const { data: a } = await sb().from("mock_attempts").select("*").eq("id", id).maybeSingle();
    if (!a) throw new Error("Result not found.");
    if (a.status !== "submitted") throw new Error("This test is still in progress.");
    const [{ data: mock }, { data: mtq }, keys] = await Promise.all([
      sb().from("mock_tests").select("id, title").eq("id", a.mock_test_id).maybeSingle(),
      sb().from("mock_test_questions").select("question_id, position").eq("mock_test_id", a.mock_test_id).order("position"),
      api.mockKeys(id),
    ]);
    const questions = await loadRendered((mtq ?? []).map((r) => r.question_id as string));
    return { a, mock, questions, keys };
  }, [id]);
  if (loading && !data) return <PageSkeleton />;
  if (error || !data) return <ErrorBox message={error ?? "Result not found."} />;
  const { a, mock, questions, keys } = data;
  const responses = (a.responses ?? {}) as Record<string, { r: StudentResponse; t: number }>;
  const results = (a.results ?? {}) as Record<string, { c: boolean | null; m: number }>;
  const summary = (a.summary ?? { subjects: [], chapters: [] }) as { subjects: SectionSummary[]; chapters: SectionSummary[] };
  const attempted = (a.correct ?? 0) + (a.incorrect ?? 0);
  const detail = Object.keys(results).length > 0;
  const rows = questions
    .map((q, i) => ({ q, i, r: results[q.id], resp: responses[q.id] }))
    .filter(({ r }) => (filter === "wrong" ? r?.c === false : filter === "skipped" ? !r || r.c === null : filter === "correct" ? r?.c === true : true));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/mocks/" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Mock tests</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">Result{a.auto_submitted ? " · auto-submitted" : ""}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{mock?.title}</h1>
            <p className="text-sm text-muted">Submitted {formatDateTime(a.submitted_at)}</p>
          </div>
          <div className="flex gap-2">
            <LinkButton href="/mistakes/" variant="secondary"><NotebookPen className="h-4 w-4" /> Classify mistakes</LinkButton>
            {mock ? <LinkButton href={`/mocks/test/?id=${mock.id}`}>Retake</LinkButton> : null}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-primary/30 bg-primary-soft p-4 sm:col-span-2 lg:col-span-1">
          <p className="text-[13px] text-muted">Score</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular">{a.score}<span className="text-base text-muted"> / {a.max_score}</span></p>
        </div>
        <StatCard label="Correct" value={a.correct} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Incorrect" value={a.incorrect} icon={<XCircle className="h-4 w-4" />} tone="danger" />
        <StatCard label="Unattempted" value={a.unattempted} icon={<MinusCircle className="h-4 w-4" />} tone="neutral" />
        <StatCard label="Accuracy" value={`${pct(a.correct ?? 0, attempted)}%`} hint={`Time used ${formatDuration(a.time_spent_sec ?? 0)}`} icon={<Target className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Subject-wise</CardTitle></CardHeader><CardContent><SectionTable rows={summary.subjects} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Chapter-wise</CardTitle></CardHeader><CardContent><SectionTable rows={[...summary.chapters].sort((x, y) => pct(x.correct, x.total) - pct(y.correct, y.total))} /></CardContent></Card>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold tracking-tight">Question review</h2>
          {[["all", "All"], ["wrong", "Incorrect"], ["skipped", "Unattempted"], ["correct", "Correct"]].map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-xs ${filter === k ? "bg-primary-soft text-primary dark:text-accent" : "text-muted hover:bg-surface-2"}`}>{l}</button>
          ))}
        </div>
        {!detail ? <p className="mb-3 text-sm text-muted">Answer-level detail is kept for your 15 most recent attempts.</p> : null}
        <div className="space-y-3">
          {rows.map(({ q, i, r, resp }) => {
            const key = keys[q.id] as KeyInfo | undefined;
            const status = r?.c === true ? "correct" : r?.c === false ? "wrong" : "skipped";
            const chosen = resp?.r?.options ?? [];
            return (
              <details key={q.id} className="group rounded-2xl border border-line bg-surface open:border-line-strong">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-semibold ${status === "correct" ? "bg-success-soft text-success" : status === "wrong" ? "bg-danger-soft text-danger" : "bg-surface-2 text-muted"}`}>{i + 1}</span>
                  <Html html={q.statementHtml} className="line-clamp-1 min-w-0 flex-1 text-sm" />
                  <span className="hidden text-xs text-muted sm:inline">{q.chapter}</span>
                  <span className="flex items-center gap-1 text-xs text-muted"><Clock3 className="h-3 w-3" />{formatDuration(Number(resp?.t ?? 0))}</span>
                  <Badge tone={status === "correct" ? "success" : status === "wrong" ? "danger" : "neutral"} className="tabular">{Number(r?.m ?? 0) > 0 ? "+" : ""}{Number(r?.m ?? 0)}</Badge>
                </summary>
                <div className="space-y-4 border-t border-line p-4">
                  <Html html={q.statementHtml} />
                  {q.options.length ? (
                    <ul className="space-y-1.5 text-sm">
                      {q.options.map((o) => {
                        const right = key?.k?.includes(o.label);
                        const mine = chosen.includes(o.label);
                        return (
                          <li key={o.label} className={`flex gap-2 rounded-lg px-3 py-2 ${right ? "bg-success-soft" : mine ? "bg-danger-soft" : "bg-surface-2"}`}>
                            <span className="font-mono text-xs font-semibold">{o.label}</span>
                            <Html html={o.html} className="flex-1" />
                            {mine ? <span className="text-[11px] text-muted">your answer</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  <p className="text-sm">
                    <span className="text-muted">Your answer: </span><span className="font-mono">{q.qtype === "numerical" ? resp?.r?.numeric ?? "—" : chosen.join(", ") || "—"}</span>
                    <span className="mx-2 text-subtle">·</span>
                    <span className="text-muted">Correct: </span><span className="font-mono">{formatKey(q.qtype, key)}</span>
                  </p>
                  {solutions[q.id] !== undefined ? (
                    <div className="rounded-xl bg-surface-2 p-4">
                      <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-subtle">Solution</p>
                      {solutions[q.id] ? <Html html={solutions[q.id]} className="text-sm" /> : <p className="text-sm text-muted">No written solution yet.</p>}
                    </div>
                  ) : (
                    <Button size="sm" variant="soft" onClick={async () => {
                      const s = await api.solution(q.id).catch(() => null);
                      setSolutions((m) => ({ ...m, [q.id]: s ? renderMath(s.sol ?? "") : "" }));
                    }}>Show solution</Button>
                  )}
                </div>
              </details>
            );
          })}
          {!rows.length ? <p className="text-sm text-muted">Nothing in this filter.</p> : null}
        </div>
      </section>
    </div>
  );
}

function SectionTable({ rows }: { rows: SectionSummary[] }) {
  if (!rows?.length) return <p className="text-sm text-muted">No data.</p>;
  return (
    <div className="space-y-3">
      {rows.map((s) => {
        const acc = pct(s.correct, s.correct + s.incorrect);
        return (
          <div key={s.key}>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{s.label}</span>
              <span className="shrink-0 font-mono text-xs text-muted tabular">{s.score}/{s.max} · ✓{s.correct} ✗{s.incorrect} –{s.unattempted}</span>
            </div>
            <Progress className="mt-1.5" value={acc} tone={acc >= 70 ? "success" : acc >= 40 ? "warning" : "danger"} />
          </div>
        );
      })}
    </div>
  );
}

export default function ResultPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Result />
    </Suspense>
  );
}
