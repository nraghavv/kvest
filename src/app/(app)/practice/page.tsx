"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BookMarked, ChevronRight, History, NotebookPen, PenLine, Timer } from "lucide-react";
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
import { EXAMS, examFamily } from "@/lib/exams";
import { useStart } from "@/lib/start";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";
import type { ExamCode } from "@/lib/types";
import { useRouter } from "next/navigation";

function Practice() {
  const sp = useSearchParams();
  const router = useRouter();
  const { profile, session } = useAuth();
  const exam = profile!.target_exam as ExamCode;
  const { data } = useAsync(async () => {
    const [syllabus, { data: sessions }] = await Promise.all([
      syllabusFor(examFamily(exam)),
      sb().from("practice_sessions").select("id, title, mode, kind, question_ids, created_at, completed_at, score, max_score")
        .eq("user_id", session!.user.id).order("created_at", { ascending: false }).limit(8),
    ]);
    return { syllabus, sessions: sessions ?? [] };
  }, [exam]);
  const { pending, error, start } = useStart();
  if (!data) return <PageSkeleton />;
  const g = (fd: FormData, k: string) => (fd.get(k) ? String(fd.get(k)) : null);

  return (
    <>
      <PageHeader eyebrow="Practice" title="Build a practice session" description="Pick what to work on. Practice mode checks answers as you go; test mode hides them until you finish and applies exam-style scoring." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardContent>
            <SubmitForm
              submitLabel={<><PenLine className="h-4 w-4" /> Start session</>}
              pendingLabel="Preparing questions…"
              size="lg"
              buttonClassName="mt-6 w-full sm:w-auto"
              onSubmit={async (fd) => {
                const id = await api.createPracticeSession({
                  exam: (g(fd, "exam") as ExamCode) ?? exam, subject: g(fd, "subjectId"), chapter: g(fd, "chapterId"), topic: g(fd, "topicId"),
                  difficulty: g(fd, "difficulty"), qtype: g(fd, "qtype"), pool: g(fd, "pool") ?? "all", count: Number(g(fd, "count") ?? 10), mode: g(fd, "mode") ?? "practice",
                });
                router.push(`/practice/session/?id=${id}`);
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Examination" htmlFor="exam">
                  <Select id="exam" name="exam" defaultValue={exam}>
                    {EXAMS.filter((e) => e.family === examFamily(exam)).map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
                  </Select>
                </Field>
                <Field label="Mode" htmlFor="mode">
                  <Select id="mode" name="mode" defaultValue="practice">
                    <option value="practice">Practice — instant feedback</option>
                    <option value="test">Test — scored at the end</option>
                  </Select>
                </Field>
                <SyllabusSelect syllabus={data.syllabus} defaults={{ subjectId: sp.get("subjectId") ?? undefined, chapterId: sp.get("chapterId") ?? undefined }} />
                <Field label="Difficulty" htmlFor="difficulty">
                  <Select id="difficulty" name="difficulty" defaultValue="all">
                    <option value="all">Mixed difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                  </Select>
                </Field>
                <Field label="Question type" htmlFor="qtype">
                  <Select id="qtype" name="qtype" defaultValue="all">
                    <option value="all">All types</option><option value="single">Single correct</option><option value="multiple">Multiple correct</option><option value="numerical">Numerical</option>
                  </Select>
                </Field>
                <Field label="Questions from" htmlFor="pool">
                  <Select id="pool" name="pool" defaultValue={sp.get("pool") ?? "all"}>
                    <option value="all">Mixed — any question</option>
                    <option value="unattempted">Unattempted only</option>
                    <option value="attempted">Previously attempted</option>
                    <option value="incorrect">Incorrect only</option>
                    <option value="bookmarked">Bookmarked only</option>
                  </Select>
                </Field>
                <Field label="Number of questions" htmlFor="count">
                  <Select id="count" name="count" defaultValue="10">{[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
                </Field>
              </div>
            </SubmitForm>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3">
              <p className="text-sm font-semibold">Quick revision</p>
              {error ? <p className="text-sm text-danger">{error}</p> : null}
              {[
                { source: "unrevised", label: "Unrevised mistakes", icon: NotebookPen },
                { source: "bookmarks", label: "Bookmarked questions", icon: BookMarked },
                { source: "attempted", label: "Previously attempted", icon: History },
              ].map(({ source, label, icon: Icon }) => (
                <Button key={source} variant="secondary" className="w-full justify-start" disabled={pending !== null}
                  onClick={() => start(source, async () => `/practice/session/?id=${await api.createRevision({ source, count: 10, exam })}`)}>
                  <Icon className="h-4 w-4" /> {pending === source ? "Preparing…" : label}<ChevronRight className="ml-auto h-4 w-4" />
                </Button>
              ))}
            </CardContent>
          </Card>
          <div>
            <p className="mb-2 text-sm font-semibold">Recent sessions</p>
            {data.sessions.length ? (
              <ul className="space-y-2">
                {data.sessions.map((s) => (
                  <li key={s.id}>
                    <Link href={`/practice/session/?id=${s.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-line-strong">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted">{s.mode === "test" ? <Timer className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{s.title}</p>
                        <p className="text-xs text-muted">{(s.question_ids as string[]).length} questions · {formatDateTime(s.created_at)}</p>
                      </div>
                      {s.mode === "test" ? (s.completed_at ? <Badge tone="success">{s.score}/{s.max_score}</Badge> : <Badge tone="warning">Open</Badge>) : <Badge>{s.kind === "revision" ? "Revision" : "Practice"}</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<PenLine className="h-5 w-5" />} title="No sessions yet" description="Your first session will show up here." />}
          </div>
        </div>
      </div>
    </>
  );
}

export default function PracticePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Practice />
    </Suspense>
  );
}
