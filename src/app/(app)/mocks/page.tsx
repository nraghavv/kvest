"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronRight, Clock3, FileText, PlayCircle, Timer, Trophy } from "lucide-react";
import { SubmitForm } from "@/components/submit-form";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { syllabusFor } from "@/lib/content";
import { EXAMS, examFamily, examLabel, isExamCode } from "@/lib/exams";
import { getOverview, invalidateOverview } from "@/lib/overview";
import { useStart } from "@/lib/start";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";
import type { ExamCode } from "@/lib/types";

const KIND_LABEL: Record<string, string> = { full: "Full length", subject: "Subject-wise", chapter: "Chapter-wise", custom: "Custom", daily: "Daily" };

function Mocks() {
  const sp = useSearchParams();
  const router = useRouter();
  const { profile, session } = useAuth();
  const exam = (isExamCode(sp.get("exam")) ? sp.get("exam") : profile!.target_exam) as ExamCode;
  const { data } = useAsync(async () => {
    const closed = await api.closeExpiredMocks().catch(() => 0);
    if (closed) invalidateOverview();
    const [{ data: official }, { data: mine }, o, syllabus] = await Promise.all([
      sb().from("mock_tests").select("id, title, kind, duration_minutes, description, question_count").is("owner_id", null).eq("is_published", true).neq("kind", "daily").eq("exam", exam).order("created_at", { ascending: false }).limit(50),
      sb().from("mock_tests").select("id, title, kind, duration_minutes, question_count, created_at").eq("owner_id", session!.user.id).order("created_at", { ascending: false }).limit(6),
      getOverview(closed > 0),
      syllabusFor(examFamily(exam)),
    ]);
    return { official: official ?? [], mine: mine ?? [], o, syllabus };
  }, [exam]);
  const { pending, error, start } = useStart();
  if (!data) return <PageSkeleton />;
  const g = (fd: FormData, k: string) => (fd.get(k) ? String(fd.get(k)) : null);

  return (
    <>
      <PageHeader
        eyebrow="Mock tests"
        title="Exam simulator"
        description="Timed, autosaved and evaluated on the server. Marking follows the exam template, which can be updated as official patterns change."
        actions={
          <Select aria-label="Examination" className="w-44" value={exam} onChange={(e) => router.push(`/mocks/?exam=${e.target.value}`)}>
            {EXAMS.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
          </Select>
        }
      />
      {error ? <p className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p> : null}

      {data.o.openMocks.length ? (
        <div className="mb-6 space-y-2">
          {data.o.openMocks.map((a) => (
            <Link key={a.id} href={`/exam/?id=${a.id}`} className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft p-4 transition-colors hover:border-primary">
              <PlayCircle className="h-5 w-5 text-primary dark:text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Resume: {a.title}</p>
                <p className="text-xs text-muted">Ends {formatDateTime(a.deadline)} — the clock keeps running.</p>
              </div>
              <ChevronRight className="h-4 w-4" />
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-4 bg-[linear-gradient(120deg,var(--primary-soft),transparent_75%)] p-5 sm:flex-row sm:items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-fg"><CalendarDays className="h-5 w-5" /></span>
              <div className="flex-1">
                <p className="font-semibold">Daily practice challenge · {examLabel(exam)}</p>
                <p className="text-sm text-muted">10 questions · 20 minutes · a fresh set every day</p>
              </div>
              <Button disabled={pending !== null} onClick={() => start("daily", async () => `/mocks/test/?id=${await api.dailyChallenge(exam)}`)}>
                {pending === "daily" ? "Loading…" : "Take today's challenge"}
              </Button>
            </div>
          </Card>

          <section>
            <h2 className="mb-3 text-sm font-semibold">Available mock tests · {examLabel(exam)}</h2>
            {data.official.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.official.map((m) => (
                  <Link key={m.id} href={`/mocks/test/?id=${m.id}`} className="group rounded-2xl border border-line bg-surface p-4 transition-all hover:-translate-y-0.5 hover:border-line-strong">
                    <Badge tone="primary">{KIND_LABEL[m.kind]}</Badge>
                    <p className="mt-3 font-semibold tracking-tight">{m.title}</p>
                    {m.description ? <p className="mt-1 line-clamp-2 text-xs text-muted">{m.description}</p> : null}
                    <p className="mt-3 flex items-center gap-3 text-xs text-muted">
                      <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{m.question_count} questions</span>
                      <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{m.duration_minutes} min</span>
                    </p>
                  </Link>
                ))}
              </div>
            ) : <EmptyState icon={<Timer className="h-5 w-5" />} title="No published mocks for this exam yet" description="Build your own from the question bank on the right." />}
          </section>

          {data.mine.length ? (
            <section>
              <h2 className="mb-3 text-sm font-semibold">Your mocks</h2>
              <ul className="space-y-2">
                {data.mine.map((m) => (
                  <li key={m.id}>
                    <Link href={`/mocks/test/?id=${m.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                      <Badge>{KIND_LABEL[m.kind]}</Badge>
                      <span className="min-w-0 flex-1 truncate text-sm">{m.title}</span>
                      <span className="text-xs text-muted">{m.question_count} Q · {m.duration_minutes}m</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardContent>
              <p className="mb-4 font-semibold">Create a mock</p>
              <SubmitForm
                submitLabel="Create mock"
                pendingLabel="Building…"
                buttonClassName="mt-5 w-full"
                onSubmit={async (fd) => {
                  const id = await api.createCustomMock({
                    exam, kind: g(fd, "kind") ?? "custom", subject: g(fd, "subjectId"), chapter: g(fd, "chapterId"),
                    difficulty: g(fd, "difficulty") ?? "all", count: Number(g(fd, "count") ?? 20), duration: Number(g(fd, "duration") ?? 45),
                  });
                  router.push(`/mocks/test/?id=${id}`);
                }}
              >
                <div className="grid gap-3">
                  <Field label="Type" htmlFor="kind">
                    <Select id="kind" name="kind" defaultValue="custom">
                      <option value="full">Full length (exam template pattern)</option>
                      <option value="subject">Subject-wise</option>
                      <option value="chapter">Chapter-wise</option>
                      <option value="custom">Custom mix</option>
                    </Select>
                  </Field>
                  <SyllabusSelect syllabus={data.syllabus} showTopic={false} allLabel="Any" />
                  <Field label="Difficulty" htmlFor="difficulty">
                    <Select id="difficulty" name="difficulty" defaultValue="all"><option value="all">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Questions" htmlFor="count">
                      <Select id="count" name="count" defaultValue="20">{[10, 15, 20, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
                    </Field>
                    <Field label="Duration" htmlFor="duration">
                      <Select id="duration" name="duration" defaultValue="45">{[15, 30, 45, 60, 90, 120, 180].map((n) => <option key={n} value={n}>{n} min</option>)}</Select>
                    </Field>
                  </div>
                  <p className="text-xs text-subtle">Full-length mocks use the template&apos;s section pattern and duration; the other settings apply to subject, chapter and custom mocks.</p>
                </div>
              </SubmitForm>
            </CardContent>
          </Card>

          <section>
            <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">Recent results <Link href="/analytics/" className="text-xs font-normal text-muted hover:text-fg">Analytics →</Link></h2>
            {data.o.mocks.length ? (
              <ul className="space-y-2">
                {data.o.mocks.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <Link href={`/mocks/result/?id=${a.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                      <Trophy className="h-4 w-4 text-warning" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{a.title}</p>
                        <p className="text-xs text-muted">{formatDateTime(a.submitted_at)}</p>
                      </div>
                      <span className="font-mono text-sm tabular">{a.score}/{a.max}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No results yet" description="Finish a mock to see your score breakdown here." />}
          </section>
        </div>
      </div>
    </>
  );
}

export default function MocksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Mocks />
    </Suspense>
  );
}
