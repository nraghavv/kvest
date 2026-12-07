"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Pencil, Timer, Trophy, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { adminApi, fmtDuration, loginOf, pct } from "@/lib/admin-api";
import { examLabel } from "@/lib/exams";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";

function Results() {
  const id = useSearchParams().get("id") ?? "";
  const { data: r, error, loading, reload } = useAsync(() => adminApi.mockResults(id), [id]);
  if (!id) return <ErrorBox message="No mock selected." />;
  if (loading && !r) return <PageSkeleton />;
  if (error || !r) return <ErrorBox message={error ?? "Could not load results."} retry={reload} />;

  const done = r.attempts.filter((a) => a.status === "submitted");
  const pcts = done.map((a) => pct(Math.max(0, a.score ?? 0), a.max ?? 0));
  const avg = pcts.length ? Math.round((pcts.reduce((x, y) => x + y, 0) / pcts.length) * 10) / 10 : null;
  const sections = Array.from(new Set(r.questions.map((q) => q.section)));
  const hardest = [...r.questions].filter((q) => q.attempted > 0).sort((a, b) => a.correct / a.attempted - b.correct / b.attempted).slice(0, 10);

  return (
    <div className="space-y-5">
      <Link href="/admin/mocks/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> All mocks</Link>
      <PageHeader
        eyebrow={`Mock results · ${examLabel(r.mock.exam as never)}`}
        title={r.mock.title}
        description={`${r.mock.questions} questions · ${r.mock.duration} min · ${r.mock.published ? "live for students" : "not published"}`}
        actions={<LinkButton href={`/admin/mocks/build/?id=${r.mock.id}`} variant="outline"><Pencil className="h-4 w-4" /> Edit mock</LinkButton>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Submitted" value={done.length} hint={`${r.attempts.length - done.length} in progress`} icon={<Users />} />
        <StatCard label="Average" value={avg != null ? `${avg}%` : "—"} icon={<Timer />} tone="primary" />
        <StatCard label="Highest" value={pcts.length ? `${Math.max(...pcts)}%` : "—"} icon={<Trophy />} tone="success" />
        <StatCard label="Lowest" value={pcts.length ? `${Math.min(...pcts)}%` : "—"} icon={<Timer />} tone="warning" />
      </div>

      <Card>
        <CardHeader><CardTitle>Students</CardTitle></CardHeader>
        <CardContent>
          {r.attempts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left">
                    {["#", "Student", "Score", "Correct", "Wrong", "Skipped", "Time", "Submitted"].map((h, i) => (
                      <th key={h} className={`label pb-2 font-semibold ${i >= 2 && i <= 6 ? "pl-3 text-right" : i === 7 ? "pl-3" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.attempts.map((a, i) => (
                    <tr key={a.id} className="border-t border-ink-700/60">
                      <td className="num py-2.5 pr-2 text-muted">{a.status === "submitted" ? i + 1 : "—"}</td>
                      <td className="py-2.5 pr-3">
                        <Link href={`/admin/student/?id=${a.user_id}`} className="font-medium text-white hover:underline">{a.name}</Link>
                        <div className="text-xs text-muted">{loginOf(a)}</div>
                      </td>
                      <td className="num py-2.5 text-right">{a.status === "submitted" ? `${a.score}/${a.max} (${pct(Math.max(0, a.score ?? 0), a.max ?? 0)}%)` : <Badge tone="warning">In progress</Badge>}</td>
                      <td className="num py-2.5 text-right text-emerald-300">{a.correct ?? "—"}</td>
                      <td className="num py-2.5 text-right text-inf-300">{a.incorrect ?? "—"}</td>
                      <td className="num py-2.5 text-right">{a.unattempted ?? "—"}</td>
                      <td className="num py-2.5 text-right">{fmtDuration(a.time_sec)}</td>
                      <td className="py-2.5 pl-3 text-xs text-muted">{a.submitted_at ? `${formatDateTime(a.submitted_at)}${a.auto ? " · auto" : ""}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={<Users className="h-5 w-5" />} title="Nobody has attempted this mock yet" className="py-8" />}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <CardHeader><CardTitle>Hardest questions</CardTitle></CardHeader>
          <CardContent>
            {hardest.length ? (
              <ul className="space-y-3">
                {hardest.map((q) => {
                  const a = pct(q.correct, q.attempted);
                  return (
                    <li key={q.id}>
                      <div className="flex justify-between gap-2 text-sm">
                        <Link href={`/admin/question/?id=${q.id}`} className="hover:underline">Q{q.position} · {q.code} <span className="text-xs text-muted">· {q.section}</span></Link>
                        <span className="num text-xs text-muted">{q.correct}/{q.attempted} · {a}%</span>
                      </div>
                      <Progress className="mt-1.5" value={a} tone={a < 40 ? "danger" : "warning"} />
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">Appears after the first submissions.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Every question</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {sections.map((sec) => (
              <div key={sec}>
                <p className="label mb-2">{sec || "Questions"}</p>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                  {r.questions.filter((q) => q.section === sec).map((q) => {
                    const a = q.attempted ? q.correct / q.attempted : null;
                    const tone = a == null ? "bg-ink-800 text-muted" : a >= 0.7 ? "bg-emerald-400/15 text-emerald-300" : a >= 0.4 ? "bg-amber-400/15 text-amber-300" : "bg-inf/20 text-inf-300";
                    return (
                      <Link key={q.id} href={`/admin/question/?id=${q.id}`} title={`${q.code}: ${q.correct}/${q.attempted} correct`} className={`rounded-xl px-1 py-2 text-center text-xs font-semibold ${tone} hover:ring-1 hover:ring-white/30`}>
                        {q.position}
                        <span className="block text-[10px] font-normal opacity-80">{a == null ? "—" : `${Math.round(a * 100)}%`}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function MockResultsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Results />
    </Suspense>
  );
}
