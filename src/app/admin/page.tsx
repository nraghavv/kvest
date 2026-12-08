"use client";

import Link from "next/link";
import { Activity, AlertTriangle, ArrowUpRight, BookOpen, CheckCircle2, FileUp, Gauge, ListTree, PenSquare, Timer, UserPlus, Users } from "lucide-react";
import { ActivityChart } from "@/components/charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { adminApi, loginOf, pct, relDay } from "@/lib/admin-api";
import { examLabel } from "@/lib/exams";
import { useAsync } from "@/lib/use-async";

export default function AdminOverviewPage() {
  const { data: o, error, loading, reload } = useAsync(() => adminApi.overview(), []);
  if (loading && !o) return <PageSkeleton />;
  if (error || !o) return <ErrorBox message={error ?? "Could not load the overview."} retry={reload} />;

  const daily = o.daily.map((d) => ({
    label: new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    attempted: d.active,
    correct: d.signups,
  }));
  const accuracy = pct(o.answers_correct, o.answers_total);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin · Kvest"
        title="Platform overview"
        description="Everything happening on Kvest: students, activity, mock results and content."
        actions={
          <>
            <LinkButton href="/admin/students/" variant="secondary"><Users className="h-4 w-4" /> All students</LinkButton>
            <LinkButton href="/admin/mocks/build/"><Timer className="h-4 w-4" /> New mock</LinkButton>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Students" value={o.students} hint={`+${o.new_7d} this week`} icon={<Users />} />
        <StatCard label="Active today" value={o.active_today} hint={`${o.active_7d} in the last 7 days`} icon={<Activity />} tone="success" />
        <StatCard label="Mocks submitted" value={o.mocks_submitted} hint={o.avg_mock_pct != null ? `Average ${o.avg_mock_pct}% · ${o.mocks_in_progress} in progress` : `${o.mocks_in_progress} in progress`} icon={<Timer />} tone="primary" />
        <StatCard label="Questions answered" value={o.answers_total} hint={o.answers_total ? `${accuracy}% correct overall` : "No answers yet"} icon={<CheckCircle2 />} tone="warning" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Gauge className="h-4 w-4 text-navy-300" /> Last 30 days</CardTitle>
            <span className="flex items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--chart-track)]" /> Active students</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-navy-400" /> Sign-ups</span>
            </span>
          </CardHeader>
          <CardContent><ActivityChart data={daily} /></CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-navy-300" /> Newest students</CardTitle>
            <Link href="/admin/students/" className="text-xs text-muted hover:text-fg">All</Link>
          </CardHeader>
          <CardContent>
            {o.recent_students.length ? (
              <ul className="space-y-1">
                {o.recent_students.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/student/?id=${s.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-ink-800">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-navy-100">{(s.name || "?").charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-white">{s.name}</span>
                        <span className="block truncate text-xs text-muted">{loginOf(s)} · {s.exam ? examLabel(s.exam as never) : "No exam set"}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">{relDay(s.joined)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Users className="h-5 w-5" />} title="No students yet" description="Share your Kvest link. New sign-ups appear here." className="py-8" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Timer className="h-4 w-4 text-navy-300" /> Mock performance</CardTitle>
            <Link href="/admin/mocks/" className="text-xs text-muted hover:text-fg">Manage mocks</Link>
          </CardHeader>
          <CardContent>
            {o.mocks.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="label pb-2 font-semibold">Mock</th>
                      <th className="label pb-2 text-right font-semibold">Attempts</th>
                      <th className="label pb-2 text-right font-semibold">Average</th>
                      <th className="label pb-2 text-right font-semibold">Highest</th>
                      <th className="pb-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {o.mocks.map((m) => (
                      <tr key={m.id} className="border-t border-ink-700/60">
                        <td className="py-2.5 pr-3">
                          <Link href={`/admin/mock-results/?id=${m.id}`} className="font-medium text-white hover:underline">{m.title}</Link>
                          <div className="text-xs text-muted">{m.questions} questions {m.published ? "" : "· not published"}</div>
                        </td>
                        <td className="num py-2.5 text-right">{m.attempts}</td>
                        <td className="num py-2.5 text-right">{m.avg_pct != null ? `${m.avg_pct}%` : "—"}</td>
                        <td className="num py-2.5 text-right">{m.high_pct != null ? `${m.high_pct}%` : "—"}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <Link href={`/admin/mock-results/?id=${m.id}`} className="inline-grid size-8 place-items-center rounded-full text-mute hover:bg-ink-700 hover:text-white" aria-label={`Results for ${m.title}`}><ArrowUpRight className="h-4 w-4" /></Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={<Timer className="h-5 w-5" />} title="No mocks yet" className="py-8" />
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-inf-300" /> Hardest chapters</CardTitle></CardHeader>
            <CardContent>
              {o.hardest.length ? (
                <ul className="space-y-3">
                  {o.hardest.slice(0, 6).map((h) => (
                    <li key={h.subject + h.chapter}>
                      <div className="flex justify-between gap-2 text-sm"><span className="truncate">{h.chapter} <span className="text-xs text-muted">· {h.subject}</span></span><span className="num text-xs text-muted">{h.accuracy}%</span></div>
                      <Progress className="mt-1.5" value={h.accuracy} tone={h.accuracy < 40 ? "danger" : "warning"} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Shows once students have answered at least 5 questions in a chapter.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-navy-300" /> Content</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone="success">{o.questions_published} published</Badge>
                <Link href="/admin/questions/?status=draft"><Badge tone="warning">{o.questions_draft} drafts</Badge></Link>
                {Object.entries(o.by_exam).map(([k, n]) => (
                  <Badge key={k} tone="blue">{k === "unset" ? "No exam" : examLabel(k as never)}: {n}</Badge>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <LinkButton href="/admin/question/" variant="secondary" size="sm"><PenSquare className="h-4 w-4" /> Write</LinkButton>
                <LinkButton href="/admin/import/" variant="secondary" size="sm"><FileUp className="h-4 w-4" /> Import</LinkButton>
                <LinkButton href="/admin/syllabus/" variant="secondary" size="sm"><ListTree className="h-4 w-4" /> Syllabus</LinkButton>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
