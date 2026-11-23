import type { Metadata } from "next";
import Link from "next/link";
import { BookMarked, CheckCircle2, NotebookPen, RotateCcw } from "lucide-react";
import { createRevisionSessionAction } from "@/actions/practice";
import { ActionForm } from "@/components/action-form";
import { Html } from "@/components/html";
import { MistakeControls, RemoveBookmarkButton } from "@/components/mistake-controls";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { buttonClass } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { detectWeaknesses } from "@/lib/analytics";
import { MISTAKE_CATEGORIES, examFamily } from "@/lib/exams";
import { createClient } from "@/lib/supabase/server";
import { loadRecent, loadRepeatedMistakes, loadStats } from "@/lib/student-data";
import { getRenderedQuestions, getSyllabus } from "@/lib/question-cache";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Mistake Book" };
const UUID = /^[0-9a-f-]{36}$/i;
const PAGE = 25;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type SP = { page?: string; tab?: string; subjectId?: string; chapterId?: string; topicId?: string; category?: string; status?: string; from?: string; to?: string };

type QInfo = { id: string; code: string; statement: string; difficulty: string; subject_id: string; chapter_id: string; topic_id: string | null; subjects: { name: string } | null; chapters: { name: string } | null; topics: { name: string } | null };

export default async function MistakesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = sp.tab === "bookmarks" ? "bookmarks" : "mistakes";
  const page = Math.max(1, Number(sp.page) || 1);
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const syllabus = await getSyllabus(examFamily(profile.target_exam));

  const qSelect = "id, code, difficulty, subject_id, chapter_id, topic_id, subjects(name), chapters(name), topics(name)";

  // Mistakes
  let mq = supabase
    .from("mistake_book")
    .select(`question_id, wrong_count, first_wrong_at, last_wrong_at, category, note, revised, retry_correct, questions!inner(${qSelect})`)
    .eq("user_id", user.id)
    .order("last_wrong_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  if (sp.subjectId && UUID.test(sp.subjectId)) mq = mq.eq("questions.subject_id", sp.subjectId);
  if (sp.chapterId && UUID.test(sp.chapterId)) mq = mq.eq("questions.chapter_id", sp.chapterId);
  if (sp.topicId && UUID.test(sp.topicId)) mq = mq.eq("questions.topic_id", sp.topicId);
  if (sp.category === "unclassified") mq = mq.is("category", null);
  else if (sp.category && MISTAKE_CATEGORIES.some((c) => c.value === sp.category)) mq = mq.eq("category", sp.category);
  if (sp.status === "unrevised") mq = mq.eq("revised", false);
  if (sp.status === "revised") mq = mq.eq("revised", true);
  if (sp.status === "fixed") mq = mq.eq("retry_correct", true);
  if (sp.from && DATE.test(sp.from)) mq = mq.gte("last_wrong_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to && DATE.test(sp.to)) mq = mq.lte("last_wrong_at", `${sp.to}T23:59:59+05:30`);

  const [{ data: mistakes, error }, { data: bookmarks }, { count: totalMistakes }, statRows, recentRows, repeated] = await Promise.all([
    tab === "mistakes" ? mq : Promise.resolve({ data: [], error: null }),
    tab === "bookmarks"
      ? supabase.from("bookmarks").select(`question_id, created_at, questions!inner(${qSelect})`).eq("user_id", user.id).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE)
      : Promise.resolve({ data: [] }),
    supabase.from("mistake_book").select("question_id", { count: "exact", head: true }).eq("user_id", user.id),
    loadStats(supabase, user.id),
    loadRecent(supabase, user.id, 100),
    loadRepeatedMistakes(supabase, user.id),
  ]);
  const weak = detectWeaknesses(statRows, repeated, recentRows).slice(0, 5);

  const mistakeRows = ((mistakes ?? []) as unknown[]).slice(0, PAGE);
  const bookmarkRows = ((bookmarks ?? []) as unknown[]).slice(0, PAGE);
  const hasMore = ((tab === "mistakes" ? mistakes : bookmarks) ?? []).length > PAGE;
  const visibleIds = (tab === "mistakes" ? (mistakeRows as { question_id: string }[]) : (bookmarkRows as { question_id: string }[])).map((r) => r.question_id);
  const htmlOf = new Map((await getRenderedQuestions(visibleIds)).map((q) => [q.id, q.statementHtml]));
  const pageLink = (p: number) => `/mistakes?${new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][])}`;
  type M = { question_id: string; wrong_count: number; last_wrong_at: string; category: string | null; note: string | null; revised: boolean; retry_correct: boolean | null; questions: QInfo };
  type B = { question_id: string; created_at: string; questions: QInfo };

  return (
    <>
      <PageHeader eyebrow="Mistake book" title="Learn from every wrong answer" description="Incorrect answers are collected automatically. Classify why they happened, retry them and mark them revised." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="mb-4 flex gap-1 rounded-xl border border-line bg-surface p-1">
            {[["mistakes", "Mistakes", NotebookPen, totalMistakes ?? 0], ["bookmarks", "Bookmarks", BookMarked, null]].map(([k, l, Icon, n]) => {
              const I = Icon as typeof NotebookPen;
              return (
                <Link key={k as string} href={`/mistakes?tab=${k}`} className={cn("flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm", tab === k ? "bg-primary-soft font-medium text-fg" : "text-muted hover:text-fg")}>
                  <I className="h-4 w-4" /> {l as string} {n !== null ? <span className="font-mono text-xs text-muted">{n as number}</span> : null}
                </Link>
              );
            })}
          </div>

          {tab === "mistakes" ? (
            <>
              <form method="get" className="mb-4 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3">
                <input type="hidden" name="tab" value="mistakes" />
                <SyllabusSelect syllabus={syllabus} defaults={{ subjectId: sp.subjectId, chapterId: sp.chapterId, topicId: sp.topicId }} />
                <Field label="Mistake type" htmlFor="category">
                  <Select id="category" name="category" defaultValue={sp.category ?? ""}>
                    <option value="">Any type</option>
                    <option value="unclassified">Unclassified</option>
                    {MISTAKE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                </Field>
                <Field label="Status" htmlFor="status">
                  <Select id="status" name="status" defaultValue={sp.status ?? ""}>
                    <option value="">Any status</option>
                    <option value="unrevised">Not revised</option>
                    <option value="revised">Revised</option>
                    <option value="fixed">Correct on retry</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="From" htmlFor="from"><Input id="from" name="from" type="date" defaultValue={sp.from ?? ""} /></Field>
                  <Field label="To" htmlFor="to"><Input id="to" name="to" type="date" defaultValue={sp.to ?? ""} /></Field>
                </div>
                <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
                  <button type="submit" className={buttonClass("primary", "sm")}>Filter</button>
                  <Link href="/mistakes" className={buttonClass("ghost", "sm")}>Reset</Link>
                </div>
              </form>
              {error ? <p className="mb-3 text-sm text-danger">{error.message}</p> : null}
              {(mistakeRows as M[])?.length ? (
                <ul className="space-y-3">
                  {(mistakeRows as M[]).map((m) => (
                    <li key={m.question_id} className="rounded-2xl border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-subtle">{m.questions.code}</span>
                        <Badge tone={difficultyTone(m.questions.difficulty)} className="capitalize">{m.questions.difficulty}</Badge>
                        <span className="text-xs text-muted">{m.questions.chapters?.name}{m.questions.topics ? ` · ${m.questions.topics.name}` : ""}</span>
                        {m.retry_correct ? <Badge tone="success"><CheckCircle2 className="h-3 w-3" /> Fixed on retry</Badge> : null}
                        <span className="ml-auto text-xs text-muted">Wrong {m.wrong_count}× · last {formatDate(m.last_wrong_at, { day: "numeric", month: "short" })}</span>
                      </div>
                      <Link href={`/questions/${m.question_id}`} className="mt-2 block hover:opacity-90">
                        <Html html={htmlOf.get(m.question_id) ?? ""} className="line-clamp-3 text-sm" />
                      </Link>
                      <div className="mt-3 border-t border-line pt-3">
                        <MistakeControls questionId={m.question_id} category={m.category} revised={m.revised} note={m.note} />
                      </div>
                      <div className="mt-2 flex gap-3 text-xs">
                        <Link href={`/questions/${m.question_id}`} className="inline-flex items-center gap-1 text-primary hover:underline dark:text-accent"><RotateCcw className="h-3 w-3" /> Retry & view solution</Link>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={<NotebookPen className="h-5 w-5" />} title={totalMistakes ? "No mistakes match these filters" : "Your mistake book is empty"} description={totalMistakes ? "Try clearing a filter." : "Wrong answers from practice and mocks will collect here automatically."} />
              )}
            </>
          ) : (bookmarkRows as B[])?.length ? (
            <ul className="space-y-3">
              {(bookmarkRows as B[]).map((b) => (
                <li key={b.question_id} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-subtle">{b.questions.code}</span>
                    <Badge tone={difficultyTone(b.questions.difficulty)} className="capitalize">{b.questions.difficulty}</Badge>
                    <span className="text-xs text-muted">{b.questions.subjects?.name} · {b.questions.chapters?.name}</span>
                    <span className="ml-auto"><RemoveBookmarkButton questionId={b.question_id} /></span>
                  </div>
                  <Link href={`/questions/${b.question_id}`} className="mt-2 block hover:opacity-90">
                    <Html html={htmlOf.get(b.question_id) ?? ""} className="line-clamp-3 text-sm" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<BookMarked className="h-5 w-5" />} title="No bookmarks yet" description="Tap the bookmark icon on any question to save it here." />
          )}
          {page > 1 || hasMore ? (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
              {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={pageLink(page - 1)}>Previous</Link> : <span />}
              <span className="text-muted">Page {page}</span>
              {hasMore ? <Link className={buttonClass("secondary", "sm")} href={pageLink(page + 1)}>Next</Link> : <span />}
            </nav>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-3">
              <p className="font-semibold">Revision session</p>
              <ActionForm action={createRevisionSessionAction} submitLabel={<><RotateCcw className="h-4 w-4" /> Start revision</>} pendingLabel="Preparing…" buttonClassName="mt-3 w-full">
                <div className="space-y-3">
                  <Field label="Questions from" htmlFor="source">
                    <Select id="source" name="source" defaultValue="unrevised">
                      <option value="unrevised">Unrevised mistakes</option>
                      <option value="mistakes">All mistakes</option>
                      <option value="bookmarks">Bookmarks</option>
                      <option value="attempted">Previously attempted</option>
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Count" htmlFor="count">
                      <Select id="count" name="count" defaultValue="10">{[5, 10, 15, 20].map((n) => <option key={n}>{n}</option>)}</Select>
                    </Field>
                    <Field label="Mode" htmlFor="mode">
                      <Select id="mode" name="mode" defaultValue="practice"><option value="practice">Practice</option><option value="test">Test</option></Select>
                    </Field>
                  </div>
                </div>
              </ActionForm>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <p className="font-semibold">Weak topics</p>
              {weak.length ? (
                <>
                  <ul className="space-y-1.5 text-sm">
                    {weak.map((w) => <li key={w.chapterId} className="flex justify-between"><span className="truncate">{w.chapter}</span><span className="font-mono text-xs text-muted">{w.accuracy}%</span></li>)}
                  </ul>
                  <ActionForm action={createRevisionSessionAction} submitLabel="Revise weak chapters" variant="soft" buttonClassName="w-full" pendingLabel="Preparing…">
                    <input type="hidden" name="source" value="weak" />
                    <input type="hidden" name="exam" value={profile.target_exam!} />
                    <input type="hidden" name="chapterIds" value={weak.map((w) => w.chapterId).join(",")} />
                    <input type="hidden" name="count" value="15" />
                  </ActionForm>
                </>
              ) : <p className="text-sm text-muted">No weak chapters detected yet.</p>}
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
