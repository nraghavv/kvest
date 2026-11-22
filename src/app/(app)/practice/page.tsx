import type { Metadata } from "next";
import Link from "next/link";
import { BookMarked, ChevronRight, History, NotebookPen, PenLine, Timer } from "lucide-react";
import { createPracticeSessionAction, createRevisionSessionAction } from "@/actions/practice";
import { ActionForm } from "@/components/action-form";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { EXAMS, examFamily } from "@/lib/exams";
import { createClient } from "@/lib/supabase/server";
import { loadSyllabus } from "@/lib/syllabus";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Practice" };

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ subjectId?: string; chapterId?: string; topicId?: string; pool?: string }>;
}) {
  const sp = await searchParams;
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const exam = profile.target_exam!;
  const [syllabus, { data: sessions }] = await Promise.all([
    loadSyllabus(supabase, examFamily(exam)),
    supabase
      .from("practice_sessions")
      .select("id, title, mode, kind, question_ids, created_at, completed_at, score, max_score")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  return (
    <>
      <PageHeader eyebrow="Practice" title="Build a practice session" description="Pick what to work on. Practice mode checks answers as you go; test mode hides them until you finish and applies exam-style scoring." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardContent>
            <ActionForm action={createPracticeSessionAction} submitLabel={<><PenLine className="h-4 w-4" /> Start session</>} pendingLabel="Preparing questions…" size="lg" buttonClassName="mt-6 w-full sm:w-auto">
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
                <SyllabusSelect syllabus={syllabus} defaults={{ subjectId: sp.subjectId, chapterId: sp.chapterId, topicId: sp.topicId }} />
                <Field label="Difficulty" htmlFor="difficulty">
                  <Select id="difficulty" name="difficulty" defaultValue="all">
                    <option value="all">Mixed difficulty</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </Select>
                </Field>
                <Field label="Question type" htmlFor="qtype">
                  <Select id="qtype" name="qtype" defaultValue="all">
                    <option value="all">All types</option>
                    <option value="single">Single correct</option>
                    <option value="multiple">Multiple correct</option>
                    <option value="numerical">Numerical</option>
                  </Select>
                </Field>
                <Field label="Questions from" htmlFor="pool">
                  <Select id="pool" name="pool" defaultValue={sp.pool ?? "all"}>
                    <option value="all">Mixed — any question</option>
                    <option value="unattempted">Unattempted only</option>
                    <option value="attempted">Previously attempted</option>
                    <option value="incorrect">Incorrect only</option>
                    <option value="bookmarked">Bookmarked only</option>
                  </Select>
                </Field>
                <Field label="Number of questions" htmlFor="count">
                  <Select id="count" name="count" defaultValue="10">
                    {[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              </div>
            </ActionForm>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3">
              <p className="text-sm font-semibold">Quick revision</p>
              {[
                { source: "unrevised", label: "Unrevised mistakes", icon: NotebookPen },
                { source: "bookmarks", label: "Bookmarked questions", icon: BookMarked },
                { source: "attempted", label: "Previously attempted", icon: History },
              ].map(({ source, label, icon: Icon }) => (
                <ActionForm key={source} action={createRevisionSessionAction} submitLabel={<><Icon className="h-4 w-4" /> {label}<ChevronRight className="ml-auto h-4 w-4" /></>} variant="secondary" buttonClassName="w-full justify-start" pendingLabel="Preparing…">
                  <input type="hidden" name="source" value={source} />
                  <input type="hidden" name="count" value="10" />
                </ActionForm>
              ))}
            </CardContent>
          </Card>
          <div>
            <p className="mb-2 text-sm font-semibold">Recent sessions</p>
            {sessions?.length ? (
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <Link href={`/practice/${s.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-line-strong">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted">{s.mode === "test" ? <Timer className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{s.title}</p>
                        <p className="text-xs text-muted">{(s.question_ids as string[]).length} questions · {formatDateTime(s.created_at)}</p>
                      </div>
                      {s.mode === "test" ? (
                        s.completed_at ? <Badge tone="success">{s.score}/{s.max_score}</Badge> : <Badge tone="warning">Open</Badge>
                      ) : <Badge>{s.kind === "revision" ? "Revision" : "Practice"}</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<PenLine className="h-5 w-5" />} title="No sessions yet" description="Your first session will show up here." />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
