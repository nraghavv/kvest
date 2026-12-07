"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, KeyRound, NotebookPen, ShieldCheck, ShieldOff, Target, Timer, Trash2 } from "lucide-react";
import { AccuracyBarChart, ActivityChart } from "@/components/charts";
import { SubmitForm } from "@/components/submit-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Progress, StatCard } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { adminApi, fmtDuration, loginOf, pct, relDay } from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";
import { examLabel } from "@/lib/exams";
import { useAsync } from "@/lib/use-async";
import { formatDate, formatDateTime } from "@/lib/utils";

function StudentDetail() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { session } = useAuth();
  const { data: s, error, loading, reload } = useAsync(() => adminApi.student(id), [id]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");

  if (!id) return <ErrorBox message="No student selected." />;
  if (loading && !s) return <PageSkeleton />;
  if (error || !s) return <ErrorBox message={error ?? "Could not load this student."} retry={reload} />;

  const p = s.profile;
  const login = loginOf(p);
  const isMe = session?.user.id === p.id;
  const submitted = s.mocks.filter((m) => m.status === "submitted");
  const mockAvg = submitted.length ? Math.round((submitted.reduce((a, m) => a + Math.max(0, m.score ?? 0) / (m.max || 1), 0) / submitted.length) * 1000) / 10 : null;
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await fn();
      setMsg(done);
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link href="/admin/students/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> All students</Link>
      <PageHeader
        eyebrow={p.is_admin ? "Admin account" : "Student"}
        title={p.display_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{login}</span>
            {p.target_exam ? <Badge tone="blue">{examLabel(p.target_exam as never)}</Badge> : null}
            {p.target_exam_date ? <Badge>Exam {formatDate(p.target_exam_date)}</Badge> : null}
            <Badge>Joined {formatDate(p.created_at)}</Badge>
            <Badge>Last login {relDay(p.last_sign_in_at)}</Badge>
          </span>
        }
      />

      {msg ? <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">{msg}</p> : null}
      {err ? <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-inf-300">{err}</p> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Questions answered" value={s.totals.answered} hint={`${s.totals.days_active} active day${s.totals.days_active === 1 ? "" : "s"}`} icon={<Target />} />
        <StatCard label="Accuracy" value={s.totals.answered ? `${pct(s.totals.correct, s.totals.answered)}%` : "—"} hint={`${s.totals.correct} correct`} icon={<CheckCircle2 />} tone="success" />
        <StatCard label="Mocks submitted" value={submitted.length} hint={mockAvg != null ? `Average ${mockAvg}%` : "None yet"} icon={<Timer />} tone="primary" />
        <StatCard label="Time studied" value={fmtDuration(s.totals.time_sec)} hint={`${s.practice.completed}/${s.practice.sessions} practice sessions done`} icon={<Clock />} tone="warning" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Activity (last 60 days)</CardTitle></CardHeader>
          <CardContent>
            {s.daily.length ? (
              <ActivityChart data={s.daily.map((d) => ({ label: new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), attempted: d.attempted, correct: d.correct }))} />
            ) : <p className="text-sm text-muted">No activity yet.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Accuracy by subject</CardTitle></CardHeader>
          <CardContent>
            {s.subjects.length ? (
              <AccuracyBarChart height={200} data={s.subjects.map((x) => ({ label: x.subject, accuracy: pct(x.correct, x.attempted), attempted: x.attempted }))} />
            ) : <p className="text-sm text-muted">No answers yet.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Timer className="h-4 w-4 text-navy-300" /> Mock attempts</CardTitle></CardHeader>
        <CardContent>
          {s.mocks.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left">
                    {["Mock", "Score", "Correct", "Wrong", "Skipped", "Time", "Submitted"].map((h, i) => (
                      <th key={h} className={`label pb-2 font-semibold ${i >= 1 && i <= 5 ? "pl-3 text-right" : i === 6 ? "pl-3" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.mocks.map((m) => (
                    <tr key={m.id} className="border-t border-ink-700/60">
                      <td className="py-2.5 pr-3"><Link href={`/admin/mock-results/?id=${m.mock_id}`} className="font-medium text-white hover:underline">{m.title}</Link></td>
                      <td className="num py-2.5 text-right">{m.status === "submitted" ? `${m.score}/${m.max} (${pct(Math.max(0, m.score ?? 0), m.max ?? 0)}%)` : <Badge tone="warning">In progress</Badge>}</td>
                      <td className="num py-2.5 text-right text-emerald-300">{m.correct ?? "—"}</td>
                      <td className="num py-2.5 text-right text-inf-300">{m.incorrect ?? "—"}</td>
                      <td className="num py-2.5 text-right">{m.unattempted ?? "—"}</td>
                      <td className="num py-2.5 text-right">{fmtDuration(m.time_sec)}</td>
                      <td className="py-2.5 pl-3 text-xs text-muted">{m.submitted_at ? `${formatDateTime(m.submitted_at)}${m.auto ? " · auto" : ""}` : `Started ${formatDateTime(m.started_at)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={<Timer className="h-5 w-5" />} title="No mocks attempted yet" className="py-8" />}
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Chapters</CardTitle></CardHeader>
          <CardContent>
            {s.chapters.length ? (
              <ul className="space-y-3">
                {s.chapters.map((c) => {
                  const a = pct(c.correct, c.attempted);
                  return (
                    <li key={c.subject + c.chapter}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="truncate">{c.chapter} <span className="text-xs text-muted">· {c.subject}</span></span>
                        <span className="num text-xs text-muted">{c.correct}/{c.attempted} · {a}% · {c.attempted ? Math.round(c.time_sum / c.attempted) : 0}s/q</span>
                      </div>
                      <Progress className="mt-1.5" value={a} tone={a < 40 ? "danger" : a < 70 ? "warning" : "success"} />
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">No chapter data yet.</p>}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><NotebookPen className="h-4 w-4 text-navy-300" /> Mistake book</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>{s.mistakes.total} mistake{s.mistakes.total === 1 ? "" : "s"} · {s.mistakes.revised} revised</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(s.mistakes.by_category).map(([k, n]) => <Badge key={k}>{k.replace("_", " ")}: {n}</Badge>)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-navy-300" /> Reset password</CardTitle></CardHeader>
            <CardContent>
              <SubmitForm
                submitLabel="Set new password"
                pendingLabel="Saving…"
                size="sm"
                buttonClassName="mt-3"
                onSubmit={async (fd) => {
                  const r = await adminApi.resetPassword(p.username ?? p.login_email ?? p.email ?? "", String(fd.get("password") ?? ""));
                  return `${r}. Share the new password with ${p.display_name}.`;
                }}
              >
                <Field label="New password" htmlFor="pw" hint="At least 8 characters.">
                  <Input id="pw" name="password" required minLength={8} autoComplete="off" />
                </Field>
              </SubmitForm>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Access</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              {p.is_admin ? (
                <Button variant="outline" size="sm" disabled={busy || isMe} title={isMe ? "You can't remove your own access" : undefined} onClick={() => run(() => adminApi.setAdmin(p.id, false), "Admin access removed.")}>
                  <ShieldOff className="h-4 w-4" /> Remove admin access
                </Button>
              ) : (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => run(() => adminApi.setAdmin(p.id, true), `${p.display_name} is now an admin.`)}>
                  <ShieldCheck className="h-4 w-4" /> Make admin
                </Button>
              )}
              {!p.is_admin && !isMe ? (
                <div className="rounded-2xl border border-inf/25 bg-inf/5 p-4">
                  <p className="font-semibold text-white">Delete account</p>
                  <p className="mt-1 text-xs text-muted">Permanently deletes {p.display_name}&apos;s account and all their answers, mocks and mistakes. This cannot be undone.</p>
                  <div className="mt-3">
                    <Field label={`Type ${login} to confirm`} htmlFor="confirm-del">
                      <Input id="confirm-del" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} autoComplete="off" />
                    </Field>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    className="mt-3"
                    disabled={busy || confirmDelete.trim().toLowerCase() !== login.toLowerCase()}
                    onClick={async () => {
                      setBusy(true);
                      setErr(null);
                      try {
                        await adminApi.deleteStudent(p.id);
                        router.replace("/admin/students/");
                      } catch (e) {
                        setErr(e instanceof Error ? e.message : String(e));
                        setBusy(false);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> Delete permanently
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function AdminStudentPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StudentDetail />
    </Suspense>
  );
}
