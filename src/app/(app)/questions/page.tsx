"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookmarkCheck, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Search, XCircle } from "lucide-react";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Html } from "@/components/html";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { loadIndex, loadRendered, syllabusFor } from "@/lib/content";
import { EXAMS, examFamily, isExamCode, qtypeLabel } from "@/lib/exams";
import { useStart } from "@/lib/start";
import { useAsync } from "@/lib/use-async";

const PAGE = 20;

function Bank() {
  const sp = useSearchParams();
  const router = useRouter();
  const { profile } = useAuth();
  const exam = isExamCode(sp.get("exam")) ? (sp.get("exam") as string) : profile!.target_exam!;
  const family = examFamily(exam);
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const f = {
    subjectId: sp.get("subjectId") ?? "", chapterId: sp.get("chapterId") ?? "", topicId: sp.get("topicId") ?? "",
    difficulty: sp.get("difficulty") ?? "", qtype: sp.get("qtype") ?? "", q: (sp.get("q") ?? "").trim().toLowerCase(),
  };
  const { data: base, error } = useAsync(async () => {
    const [index, syllabus] = await Promise.all([loadIndex(family), syllabusFor(family)]);
    return { index, syllabus };
  }, [family]);

  const filtered = useMemo(() => {
    if (!base) return [];
    return base.index.filter((e) =>
      e.exams.includes(exam as never) &&
      (!f.subjectId || e.subject === f.subjectId) &&
      (!f.chapterId || e.chapter === f.chapterId) &&
      (!f.topicId || e.topic === f.topicId) &&
      (!f.difficulty || e.difficulty === f.difficulty) &&
      (!f.qtype || e.qtype === f.qtype) &&
      (!f.q || e.code.toLowerCase() === f.q || `${e.snippet} ${e.tags} ${e.code}`.toLowerCase().includes(f.q))
    );
  }, [base, exam, f.subjectId, f.chapterId, f.topicId, f.difficulty, f.qtype, f.q]);

  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const pageIds = pageRows.map((r) => r.id).join(",");
  const { data: extra } = useAsync(async () => {
    const ids = pageIds ? pageIds.split(",") : [];
    if (!ids.length) return { html: new Map<string, string>(), status: {} as Awaited<ReturnType<typeof api.questionStatus>> };
    const [rendered, status] = await Promise.all([loadRendered(ids), api.questionStatus(ids).catch(() => ({} as Awaited<ReturnType<typeof api.questionStatus>>))]);
    return { html: new Map(rendered.map((q) => [q.id, q.statementHtml])), status };
  }, [pageIds]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { pending, error: startError, start } = useStart();

  if (error) return <ErrorBox message={error} />;
  if (!base) return <PageSkeleton />;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const link = (p: number) => `/questions/?${new URLSearchParams(Object.entries({ ...Object.fromEntries(sp.entries()), page: String(p) }).filter(([, v]) => v))}`;

  return (
    <>
      <PageHeader eyebrow="Question bank" title="Browse questions" description="Curated, reviewed questions organised by subject, chapter and topic." />
      <form
        className="mb-6 rounded-2xl border border-line bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const q = new URLSearchParams([...fd.entries()].filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
          router.push(`/questions/?${q}`);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="q" className="sr-only">Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input id="q" name="q" defaultValue={sp.get("q") ?? ""} placeholder="Search question text or tags, or a code like KQ-000012" className="pl-9" />
            </div>
          </div>
          <Field label="Examination" htmlFor="exam">
            <Select id="exam" name="exam" defaultValue={exam}>{EXAMS.filter((e) => e.family === family).map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}</Select>
          </Field>
          <SyllabusSelect key={`${f.subjectId}-${f.chapterId}-${f.topicId}`} syllabus={base.syllabus} defaults={{ subjectId: f.subjectId, chapterId: f.chapterId, topicId: f.topicId }} />
          <Field label="Difficulty" htmlFor="difficulty">
            <Select id="difficulty" name="difficulty" defaultValue={f.difficulty}><option value="">Any difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select>
          </Field>
          <Field label="Question type" htmlFor="qtype">
            <Select id="qtype" name="qtype" defaultValue={f.qtype}><option value="">Any type</option><option value="single">Single correct</option><option value="multiple">Multiple correct</option><option value="numerical">Numerical</option></Select>
          </Field>
          <div className="flex items-end gap-2">
            <button type="submit" className={buttonClass("primary", "md", "flex-1")}>Apply filters</button>
            <Link href="/questions/" className={buttonClass("ghost", "md")}>Reset</Link>
          </div>
        </div>
      </form>

      {startError ? <p className="mb-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">{startError}</p> : null}
      {pageRows.length ? (
        <>
          <div className="mb-2 flex items-center justify-between text-sm text-muted">
            <span>{filtered.length} question{filtered.length === 1 ? "" : "s"}</span>
            {selected.size ? (
              <Button size="sm" disabled={pending !== null} onClick={() => start("sel", async () => `/practice/session/?id=${await api.createSessionFromIds([...selected])}`)}>
                {pending ? "Preparing…" : `Practise ${selected.size} selected`}
              </Button>
            ) : <span className="text-xs">Tick questions to practise them together</span>}
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {pageRows.map((r) => {
              const st = extra?.status?.[r.id];
              return (
                <li key={r.id} className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/60">
                  <input
                    type="checkbox" aria-label={`Select ${r.code}`} className="mt-1 h-4 w-4 accent-[var(--primary)]"
                    checked={selected.has(r.id)}
                    onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })}
                  />
                  <Link href={`/question/?id=${r.id}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-subtle">{r.code}</span>
                      <Badge tone={difficultyTone(r.difficulty)} className="capitalize">{r.difficulty}</Badge>
                      <Badge>{qtypeLabel(r.qtype)}</Badge>
                      {r.sample ? <Badge tone="warning">Sample</Badge> : null}
                    </div>
                    {extra?.html.get(r.id) ? <Html html={extra.html.get(r.id)!} className="mt-1.5 line-clamp-2 text-sm text-fg/90" /> : <p className="mt-1.5 line-clamp-2 text-sm text-fg/90">{r.snippet}</p>}
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                    {st?.b ? <BookmarkCheck className="h-4 w-4 text-primary dark:text-accent" aria-label="Bookmarked" /> : null}
                    {st?.a ? (st.c ? <CheckCircle2 className="h-4 w-4 text-success" aria-label="Last attempt correct" /> : <XCircle className="h-4 w-4 text-danger" aria-label="Last attempt incorrect" />) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {pages > 1 ? (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
              {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={link(page - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Link> : <span />}
              <span className="text-muted">Page {page} of {pages}</span>
              {page < pages ? <Link className={buttonClass("secondary", "sm")} href={link(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Link> : <span />}
            </nav>
          ) : null}
        </>
      ) : (
        <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No questions match" description="Try removing a filter or searching for something broader." />
      )}
    </>
  );
}

export default function QuestionBankPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Bank />
    </Suspense>
  );
}
