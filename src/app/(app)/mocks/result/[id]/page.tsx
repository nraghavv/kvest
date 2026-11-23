import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, MinusCircle, NotebookPen, Target, XCircle } from "lucide-react";
import { Html } from "@/components/html";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { requireStudent } from "@/lib/auth";
import { formatDuration, pct } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadClientQuestions, renderQuestion } from "@/lib/questions";
import { getKeys, getRenderedQuestions } from "@/lib/question-cache";
import { formatAnswer, formatResponse } from "@/lib/scoring";
import { formatDateTime } from "@/lib/utils";
import type { SectionSummary } from "@/lib/mock-engine";
import type { StudentResponse } from "@/lib/types";

export const metadata: Metadata = { title: "Mock result" };

export default async function ResultPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ filter?: string }> }) {
  const { id } = await params;
  const { filter = "all" } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStudent();
  const supabase = await createClient();
  const { data: attempt } = await supabase.from("mock_attempts").select("*, mock_tests(id, title, exam, kind)").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!attempt) notFound();
  if (attempt.status !== "submitted") redirect(`/mocks/attempt/${id}`);

  const admin = createAdminClient();
  const { data: mtq } = await admin.from("mock_test_questions").select("question_id, position").eq("mock_test_id", attempt.mock_test_id).order("position");
  const order = (mtq ?? []).map((r) => r.question_id as string);
  const [cachedQs, { data: responses }, keys] = await Promise.all([
    getRenderedQuestions(order),
    supabase.from("mock_responses").select("question_id, response, is_correct, marks, time_spent_sec, state").eq("attempt_id", id),
    getKeys(order),
  ]);
  const have = new Set(cachedQs.map((q) => q.id));
  const missing = order.filter((qid) => !have.has(qid));
  const extra = missing.length ? (await loadClientQuestions(admin, missing)).map(renderQuestion) : [];
  const qById = new Map([...cachedQs, ...extra].map((q) => [q.id, q]));
  const questions = order.filter((qid) => qById.has(qid)).map((qid) => qById.get(qid)!);
  const resp = new Map((responses ?? []).map((r) => [r.question_id as string, r]));
  const summary = (attempt.summary ?? { subjects: [], chapters: [] }) as { subjects: SectionSummary[]; chapters: SectionSummary[] };
  const attempted = (attempt.correct ?? 0) + (attempt.incorrect ?? 0);
  const mt = attempt.mock_tests as { id: string; title: string } | null;

  const filtered = questions
    .map((q, i) => ({ q, i, r: resp.get(q.id) }))
    .filter(({ r }) => (filter === "wrong" ? r?.is_correct === false : filter === "skipped" ? r?.is_correct === null || !r : filter === "correct" ? r?.is_correct === true : true));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/mocks" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Mock tests</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">Result{attempt.auto_submitted ? " · auto-submitted" : ""}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{mt?.title}</h1>
            <p className="text-sm text-muted">Submitted {formatDateTime(attempt.submitted_at)}</p>
          </div>
          <div className="flex gap-2">
            <LinkButton href="/mistakes" variant="secondary"><NotebookPen className="h-4 w-4" /> Classify mistakes</LinkButton>
            {mt ? <LinkButton href={`/mocks/${mt.id}`}>Retake</LinkButton> : null}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-primary/30 bg-primary-soft p-4 sm:col-span-2 lg:col-span-1">
          <p className="text-[13px] text-muted">Score</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular">{attempt.score}<span className="text-base text-muted"> / {attempt.max_score}</span></p>
        </div>
        <StatCard label="Correct" value={attempt.correct} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Incorrect" value={attempt.incorrect} icon={<XCircle className="h-4 w-4" />} tone="danger" />
        <StatCard label="Unattempted" value={attempt.unattempted} icon={<MinusCircle className="h-4 w-4" />} tone="neutral" />
        <StatCard label="Accuracy" value={`${pct(attempt.correct ?? 0, attempted)}%`} hint={`Time used ${formatDuration(attempt.time_spent_sec ?? 0)}`} icon={<Target className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Subject-wise</CardTitle></CardHeader>
          <CardContent><SectionTable rows={summary.subjects} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Chapter-wise</CardTitle></CardHeader>
          <CardContent><SectionTable rows={[...summary.chapters].sort((a, b) => pct(a.correct, a.total) - pct(b.correct, b.total))} /></CardContent>
        </Card>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold tracking-tight">Question review</h2>
          {[["all", "All"], ["wrong", "Incorrect"], ["skipped", "Unattempted"], ["correct", "Correct"]].map(([k, l]) => (
            <Link key={k} href={`?filter=${k}`} className={`rounded-lg px-3 py-1.5 text-xs ${filter === k ? "bg-primary-soft text-primary dark:text-accent" : "text-muted hover:bg-surface-2"}`}>{l}</Link>
          ))}
        </div>
        <div className="space-y-3">
          {filtered.map(({ q, i, r }) => {
            const cached = keys.get(q.id);
            const key = cached?.key;
            const status = r?.is_correct === true ? "correct" : r?.is_correct === false ? "wrong" : "skipped";
            return (
              <details key={q.id} className="group rounded-2xl border border-line bg-surface open:border-line-strong">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-semibold ${status === "correct" ? "bg-success-soft text-success" : status === "wrong" ? "bg-danger-soft text-danger" : "bg-surface-2 text-muted"}`}>{i + 1}</span>
                  <Html html={q.statementHtml} className="line-clamp-1 min-w-0 flex-1 text-sm" />
                  <span className="hidden text-xs text-muted sm:inline">{q.chapter}</span>
                  <span className="flex items-center gap-1 text-xs text-muted"><Clock3 className="h-3 w-3" />{formatDuration(Number(r?.time_spent_sec ?? 0))}</span>
                  <Badge tone={status === "correct" ? "success" : status === "wrong" ? "danger" : "neutral"} className="tabular">{Number(r?.marks ?? 0) > 0 ? "+" : ""}{Number(r?.marks ?? 0)}</Badge>
                </summary>
                <div className="space-y-4 border-t border-line p-4">
                  <Html html={q.statementHtml} />
                  {q.options.length ? (
                    <ul className="space-y-1.5 text-sm">
                      {q.options.map((o) => {
                        const chosen = ((r?.response as StudentResponse | undefined)?.options ?? []).includes(o.label);
                        const right = key?.correct_options.includes(o.label);
                        return (
                          <li key={o.label} className={`flex gap-2 rounded-lg px-3 py-2 ${right ? "bg-success-soft" : chosen ? "bg-danger-soft" : "bg-surface-2"}`}>
                            <span className="font-mono text-xs font-semibold">{o.label}</span>
                            <Html html={o.html} className="flex-1" />
                            {chosen ? <span className="text-[11px] text-muted">your answer</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  <p className="text-sm">
                    <span className="text-muted">Your answer: </span><span className="font-mono">{formatResponse(q.qtype, r?.response as StudentResponse)}</span>
                    <span className="mx-2 text-subtle">·</span>
                    <span className="text-muted">Correct: </span><span className="font-mono">{key ? formatAnswer(q.qtype, key) : "—"}</span>
                  </p>
                  {cached?.solutionHtml ? (
                    <div className="rounded-xl bg-surface-2 p-4">
                      <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-subtle">Solution</p>
                      <Html html={cached.solutionHtml} className="text-sm" />
                    </div>
                  ) : null}
                </div>
              </details>
            );
          })}
          {!filtered.length ? <p className="text-sm text-muted">Nothing in this filter.</p> : null}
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
              <span className="shrink-0 font-mono text-xs text-muted tabular">
                {s.score}/{s.max} · ✓{s.correct} ✗{s.incorrect} –{s.unattempted}
              </span>
            </div>
            <Progress className="mt-1.5" value={acc} tone={acc >= 70 ? "success" : acc >= 40 ? "warning" : "danger"} />
          </div>
        );
      })}
    </div>
  );
}
