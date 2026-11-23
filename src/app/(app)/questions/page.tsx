import type { Metadata } from "next";
import Link from "next/link";
import { BookmarkCheck, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Search, XCircle } from "lucide-react";
import { createSelectedSessionAction } from "@/actions/practice";
import { ActionForm } from "@/components/action-form";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Html } from "@/components/html";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { EXAMS, examFamily, isExamCode, qtypeLabel } from "@/lib/exams";
import { getRenderedQuestions } from "@/lib/question-cache";
import { createClient } from "@/lib/supabase/server";
import { getSyllabus } from "@/lib/question-cache";

export const metadata: Metadata = { title: "Question Bank" };
const PAGE = 20;
const UUID = /^[0-9a-f-]{36}$/i;

type SP = { exam?: string; subjectId?: string; chapterId?: string; topicId?: string; difficulty?: string; qtype?: string; q?: string; page?: string };

export default async function QuestionBankPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const exam = isExamCode(sp.exam) ? sp.exam : profile.target_exam!;
  const family = examFamily(exam);
  const page = Math.max(1, Number(sp.page) || 1);
  const syllabus = await getSyllabus(family);

  let query = supabase
    .from("questions")
    .select("id, code, difficulty, qtype, is_sample, year, subjects(name), chapters(name), topics(name)", { count: "exact" })
    .eq("status", "published")
    .contains("exams", [exam])
    .order("code", { ascending: true })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.subjectId && UUID.test(sp.subjectId)) query = query.eq("subject_id", sp.subjectId);
  if (sp.chapterId && UUID.test(sp.chapterId)) query = query.eq("chapter_id", sp.chapterId);
  if (sp.topicId && UUID.test(sp.topicId)) query = query.eq("topic_id", sp.topicId);
  if (sp.difficulty && ["easy", "medium", "hard"].includes(sp.difficulty)) query = query.eq("difficulty", sp.difficulty);
  if (sp.qtype && ["single", "multiple", "numerical"].includes(sp.qtype)) query = query.eq("qtype", sp.qtype);
  const term = (sp.q ?? "").trim().slice(0, 80);
  if (term) {
    if (/^kq-\d+$/i.test(term)) query = query.eq("code", term.toUpperCase());
    else query = query.textSearch("search", term, { type: "websearch", config: "english" });
  }
  const { data, count, error } = await query;
  type Row = { id: string; code: string; statement: string; difficulty: string; qtype: string; is_sample: boolean; year: number | null; subjects: { name: string } | null; chapters: { name: string } | null; topics: { name: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  const ids = rows.map((r) => r.id);

  const [{ data: attempts }, { data: bms }, rendered] = await Promise.all([
    ids.length ? supabase.from("practice_attempts").select("question_id, is_correct, created_at").eq("user_id", user.id).in("question_id", ids).not("is_correct", "is", null).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("bookmarks").select("question_id").eq("user_id", user.id).in("question_id", ids) : Promise.resolve({ data: [] }),
    getRenderedQuestions(ids),
  ]);
  const htmlOf = new Map(rendered.map((q) => [q.id, q.statementHtml]));
  const lastResult = new Map<string, boolean>();
  for (const a of (attempts ?? []) as { question_id: string; is_correct: boolean }[]) if (!lastResult.has(a.question_id)) lastResult.set(a.question_id, a.is_correct);
  const bookmarked = new Set(((bms ?? []) as { question_id: string }[]).map((b) => b.question_id));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/questions?${u.toString()}`;
  };

  return (
    <>
      <PageHeader eyebrow="Question bank" title="Browse questions" description="Curated, reviewed questions organised by subject, chapter and topic." />
      <form method="get" className="mb-6 rounded-2xl border border-line bg-surface p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="q" className="sr-only">Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input id="q" name="q" defaultValue={term} placeholder="Search question text, or a code like KQ-000012" className="pl-9" />
            </div>
          </div>
          <Field label="Examination" htmlFor="exam">
            <Select id="exam" name="exam" defaultValue={exam}>
              {EXAMS.filter((e) => e.family === family).map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
            </Select>
          </Field>
          <SyllabusSelect syllabus={syllabus} defaults={{ subjectId: sp.subjectId, chapterId: sp.chapterId, topicId: sp.topicId }} />
          <Field label="Difficulty" htmlFor="difficulty">
            <Select id="difficulty" name="difficulty" defaultValue={sp.difficulty ?? ""}>
              <option value="">Any difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </Field>
          <Field label="Question type" htmlFor="qtype">
            <Select id="qtype" name="qtype" defaultValue={sp.qtype ?? ""}>
              <option value="">Any type</option>
              <option value="single">Single correct</option>
              <option value="multiple">Multiple correct</option>
              <option value="numerical">Numerical</option>
            </Select>
          </Field>
          <div className="flex items-end gap-2">
            <button type="submit" className={buttonClass("primary", "md", "flex-1")}>Apply filters</button>
            <Link href="/questions" className={buttonClass("ghost", "md")}>Reset</Link>
          </div>
        </div>
      </form>

      {error ? <p className="mb-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">Search failed: {error.message}</p> : null}

      {rows.length ? (
        <ActionForm action={createSelectedSessionAction} submitLabel="Practise selected" pendingLabel="Preparing…" buttonClassName="mt-4">
          <div className="mb-2 flex items-center justify-between text-sm text-muted">
            <span>{total} question{total === 1 ? "" : "s"}</span>
            <span className="text-xs">Tick questions to practise them together</span>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {rows.map((r) => {
              const res = lastResult.get(r.id);
              return (
                <li key={r.id} className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/60">
                  <input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.code}`} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
                  <Link href={`/questions/${r.id}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-subtle">{r.code}</span>
                      <Badge tone={difficultyTone(r.difficulty)} className="capitalize">{r.difficulty}</Badge>
                      <Badge>{qtypeLabel(r.qtype)}</Badge>
                      {r.is_sample ? <Badge tone="warning">Sample</Badge> : null}
                      <span className="text-xs text-muted">{r.chapters?.name}{r.topics ? ` · ${r.topics.name}` : ""}</span>
                    </div>
                    <Html html={htmlOf.get(r.id) ?? ""} className="mt-1.5 line-clamp-2 text-sm text-fg/90" />
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                    {bookmarked.has(r.id) ? <BookmarkCheck className="h-4 w-4 text-primary dark:text-accent" aria-label="Bookmarked" /> : null}
                    {res === true ? <CheckCircle2 className="h-4 w-4 text-success" aria-label="Last attempt correct" /> : res === false ? <XCircle className="h-4 w-4 text-danger" aria-label="Last attempt incorrect" /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {pages > 1 ? (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
              {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={qs(page - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Link> : <span />}
              <span className="text-muted">Page {page} of {pages}</span>
              {page < pages ? <Link className={buttonClass("secondary", "sm")} href={qs(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Link> : <span />}
            </nav>
          ) : null}
        </ActionForm>
      ) : (
        <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No questions match" description="Try removing a filter or searching for something broader." />
      )}
    </>
  );
}
