import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, FileText, PlayCircle, Timer, Trophy } from "lucide-react";
import { createCustomMockAction, startDailyChallengeAction } from "@/actions/mocks";
import { ActionForm } from "@/components/action-form";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { EXAMS, examFamily, examLabel, isExamCode } from "@/lib/exams";
import { finalizeExpiredAttempts } from "@/lib/mock-engine";
import { createClient } from "@/lib/supabase/server";
import { loadSyllabus } from "@/lib/syllabus";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Mock Tests" };

const KIND_LABEL: Record<string, string> = { full: "Full length", subject: "Subject-wise", chapter: "Chapter-wise", custom: "Custom", daily: "Daily" };

export default async function MocksPage({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  const sp = await searchParams;
  const { user, profile } = await requireStudent();
  await finalizeExpiredAttempts(user.id);
  const supabase = await createClient();
  const exam = isExamCode(sp.exam) ? sp.exam : profile.target_exam!;
  const family = examFamily(exam);

  const [{ data: official }, { data: mine }, { data: open }, { data: done }, syllabus] = await Promise.all([
    supabase.from("mock_tests").select("id, title, exam, kind, duration_minutes, description, mock_test_questions(count)").is("owner_id", null).eq("is_published", true).neq("kind", "daily").eq("exam", exam).order("created_at", { ascending: false }),
    supabase.from("mock_tests").select("id, title, exam, kind, duration_minutes, created_at, mock_test_questions(count)").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(6),
    supabase.from("mock_attempts").select("id, deadline_at, mock_tests(title)").eq("user_id", user.id).eq("status", "in_progress"),
    supabase.from("mock_attempts").select("id, score, max_score, submitted_at, mock_tests(title, kind)").eq("user_id", user.id).eq("status", "submitted").order("submitted_at", { ascending: false }).limit(6),
    loadSyllabus(supabase, family),
  ]);

  type M = { id: string; title: string; exam: string; kind: string; duration_minutes: number; description?: string | null; mock_test_questions: { count: number }[] };
  const qCount = (m: M) => m.mock_test_questions?.[0]?.count ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Mock tests"
        title="Exam simulator"
        description="Timed, autosaved and evaluated on the server. Marking follows the exam template, which can be updated as official patterns change."
        actions={
          <form method="get" className="flex items-center gap-2">
            <Select name="exam" defaultValue={exam} aria-label="Examination" className="w-40">
              {EXAMS.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
            </Select>
            <button className="h-10 rounded-lg border border-line px-3 text-sm hover:bg-surface-2" type="submit">Show</button>
          </form>
        }
      />

      {open?.length ? (
        <div className="mb-6 space-y-2">
          {open.map((a) => (
            <Link key={a.id} href={`/mocks/attempt/${a.id}`} className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft p-4 transition-colors hover:border-primary">
              <PlayCircle className="h-5 w-5 text-primary dark:text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Resume: {(a.mock_tests as unknown as { title: string } | null)?.title}</p>
                <p className="text-xs text-muted">Ends {formatDateTime(a.deadline_at)} — the clock keeps running.</p>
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
              <ActionForm action={startDailyChallengeAction} submitLabel="Take today's challenge" pendingLabel="Loading…">
                <input type="hidden" name="exam" value={exam} />
              </ActionForm>
            </div>
          </Card>

          <section>
            <h2 className="mb-3 text-sm font-semibold">Available mock tests · {examLabel(exam)}</h2>
            {official?.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {(official as unknown as M[]).map((m) => (
                  <Link key={m.id} href={`/mocks/${m.id}`} className="group rounded-2xl border border-line bg-surface p-4 transition-all hover:-translate-y-0.5 hover:border-line-strong">
                    <div className="flex items-center gap-2">
                      <Badge tone="primary">{KIND_LABEL[m.kind]}</Badge>
                    </div>
                    <p className="mt-3 font-semibold tracking-tight">{m.title}</p>
                    {m.description ? <p className="mt-1 line-clamp-2 text-xs text-muted">{m.description}</p> : null}
                    <p className="mt-3 flex items-center gap-3 text-xs text-muted">
                      <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{qCount(m)} questions</span>
                      <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{m.duration_minutes} min</span>
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState icon={<Timer className="h-5 w-5" />} title="No published mocks for this exam yet" description="Build your own from the question bank on the right." />
            )}
          </section>

          {mine?.length ? (
            <section>
              <h2 className="mb-3 text-sm font-semibold">Your mocks</h2>
              <ul className="space-y-2">
                {(mine as unknown as (M & { created_at: string })[]).map((m) => (
                  <li key={m.id}>
                    <Link href={`/mocks/${m.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                      <Badge>{KIND_LABEL[m.kind]}</Badge>
                      <span className="min-w-0 flex-1 truncate text-sm">{m.title}</span>
                      <span className="text-xs text-muted">{qCount(m)} Q · {m.duration_minutes}m</span>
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
              <ActionForm action={createCustomMockAction} submitLabel="Create mock" pendingLabel="Building…" buttonClassName="mt-5 w-full">
                <input type="hidden" name="exam" value={exam} />
                <div className="grid gap-3">
                  <Field label="Type" htmlFor="kind">
                    <Select id="kind" name="kind" defaultValue="custom">
                      <option value="full">Full length (exam template pattern)</option>
                      <option value="subject">Subject-wise</option>
                      <option value="chapter">Chapter-wise</option>
                      <option value="custom">Custom mix</option>
                    </Select>
                  </Field>
                  <SyllabusSelect syllabus={syllabus} showTopic={false} allLabel="Any" />
                  <Field label="Difficulty" htmlFor="difficulty">
                    <Select id="difficulty" name="difficulty" defaultValue="all">
                      <option value="all">Mixed</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Questions" htmlFor="count">
                      <Select id="count" name="count" defaultValue="20">
                        {[10, 15, 20, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n}</option>)}
                      </Select>
                    </Field>
                    <Field label="Duration" htmlFor="duration">
                      <Select id="duration" name="duration" defaultValue="45">
                        {[15, 30, 45, 60, 90, 120, 180].map((n) => <option key={n} value={n}>{n} min</option>)}
                      </Select>
                    </Field>
                  </div>
                  <p className="text-xs text-subtle">Full-length mocks use the template&apos;s section pattern and duration; the other settings apply to subject, chapter and custom mocks.</p>
                </div>
              </ActionForm>
            </CardContent>
          </Card>

          <section>
            <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
              Recent results <Link href="/analytics" className="text-xs font-normal text-muted hover:text-fg">Analytics →</Link>
            </h2>
            {done?.length ? (
              <ul className="space-y-2">
                {done.map((a) => (
                  <li key={a.id}>
                    <Link href={`/mocks/result/${a.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                      <Trophy className="h-4 w-4 text-warning" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{(a.mock_tests as unknown as { title: string } | null)?.title}</p>
                        <p className="text-xs text-muted">{formatDateTime(a.submitted_at)}</p>
                      </div>
                      <span className="font-mono text-sm tabular">{a.score}/{a.max_score}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No results yet" description="Finish a mock to see your score breakdown here." />
            )}
          </section>
        </div>
      </div>
    </>
  );
}
