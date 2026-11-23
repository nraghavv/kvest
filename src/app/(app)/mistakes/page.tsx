"use client";

import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookMarked, CheckCircle2, NotebookPen, RotateCcw } from "lucide-react";
import { Html } from "@/components/html";
import { MistakeControls } from "@/components/mistake-controls";
import { SubmitForm } from "@/components/submit-form";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { detectWeaknesses } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { loadIndex, loadRendered, syllabusFor, type IndexEntry } from "@/lib/content";
import { MISTAKE_CATEGORIES, examFamily } from "@/lib/exams";
import { getOverview } from "@/lib/overview";
import { useStart } from "@/lib/start";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { cn, formatDate } from "@/lib/utils";
import type { ExamCode } from "@/lib/types";

const PAGE = 25;
type M = { question_id: string; wrong_count: number; last_wrong_at: string; category: string | null; note: string | null; revised: boolean; retry_correct: boolean | null };

function Mistakes() {
  const sp = useSearchParams();
  const router = useRouter();
  const { profile, session } = useAuth();
  const uid = session!.user.id;
  const exam = profile!.target_exam as ExamCode;
  const tab = sp.get("tab") === "bookmarks" ? "bookmarks" : "mistakes";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const f = { subjectId: sp.get("subjectId") ?? "", chapterId: sp.get("chapterId") ?? "", topicId: sp.get("topicId") ?? "", category: sp.get("category") ?? "", status: sp.get("status") ?? "", from: sp.get("from") ?? "", to: sp.get("to") ?? "" };

  // Mistakes are capped per student, so the whole list is small enough to filter on the device.
  const { data, reload } = useAsync(async () => {
    const [m, b, syllabus, jee, neet, o] = await Promise.all([
      sb().from("mistake_book").select("question_id, wrong_count, last_wrong_at, category, note, revised, retry_correct").eq("user_id", uid).order("last_wrong_at", { ascending: false }).limit(500),
      sb().from("bookmarks").select("question_id, created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(500),
      syllabusFor(examFamily(exam)),
      loadIndex("jee"),
      loadIndex("neet"),
      getOverview(),
    ]);
    return { mistakes: (m.data ?? []) as M[], bookmarks: (b.data ?? []) as { question_id: string; created_at: string }[], syllabus, idx: new Map([...jee, ...neet].map((e) => [e.id, e])), o };
  }, [uid, exam]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const ok = (e: IndexEntry | undefined) =>
      e && (!f.subjectId || e.subject === f.subjectId) && (!f.chapterId || e.chapter === f.chapterId) && (!f.topicId || e.topic === f.topicId);
    if (tab === "bookmarks") return data.bookmarks.filter((b) => ok(data.idx.get(b.question_id))).map((b) => ({ id: b.question_id, m: null as M | null }));
    return data.mistakes
      .filter((m) => ok(data.idx.get(m.question_id)))
      .filter((m) => (f.category === "unclassified" ? !m.category : !f.category || m.category === f.category))
      .filter((m) => (f.status === "unrevised" ? !m.revised : f.status === "revised" ? m.revised : f.status === "fixed" ? m.retry_correct : true))
      .filter((m) => (!f.from || m.last_wrong_at >= `${f.from}T00:00:00+05:30`) && (!f.to || m.last_wrong_at <= `${f.to}T23:59:59+05:30`))
      .map((m) => ({ id: m.question_id, m }));
  }, [data, tab, f.subjectId, f.chapterId, f.topicId, f.category, f.status, f.from, f.to]);

  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const ids = pageRows.map((r) => r.id).join(",");
  const { data: html } = useAsync(async () => new Map((await loadRendered(ids ? ids.split(",") : [])).map((q) => [q.id, q.statementHtml])), [ids]);
  const { pending, error, start } = useStart();
  if (!data) return <PageSkeleton />;
  const weak = detectWeaknesses(data.o.stats, data.o.repeated, data.o.trends).slice(0, 5);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const link = (p: number) => `/mistakes/?${new URLSearchParams(Object.entries({ ...Object.fromEntries(sp.entries()), page: String(p) }).filter(([, v]) => v))}`;

  return (
    <>
      <PageHeader eyebrow="Mistake book" title="Learn from every wrong answer" description="Incorrect answers are collected automatically. Classify why they happened, retry them and mark them revised." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="mb-4 flex gap-1 rounded-xl border border-line bg-surface p-1">
            {([["mistakes", "Mistakes", NotebookPen, data.mistakes.length], ["bookmarks", "Bookmarks", BookMarked, data.bookmarks.length]] as const).map(([k, l, I, n]) => (
              <Link key={k} href={`/mistakes/?tab=${k}`} className={cn("flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm", tab === k ? "bg-primary-soft font-medium text-fg" : "text-muted hover:text-fg")}>
                <I className="h-4 w-4" /> {l} <span className="font-mono text-xs text-muted">{n}</span>
              </Link>
            ))}
          </div>

          <form
            className="mb-4 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new URLSearchParams([...new FormData(e.currentTarget).entries()].filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
              router.push(`/mistakes/?${q}`);
            }}
          >
            <input type="hidden" name="tab" value={tab} />
            <SyllabusSelect key={`${f.subjectId}-${f.chapterId}`} syllabus={data.syllabus} defaults={{ subjectId: f.subjectId, chapterId: f.chapterId, topicId: f.topicId }} />
            {tab === "mistakes" ? (
              <>
                <Field label="Mistake type" htmlFor="category">
                  <Select id="category" name="category" defaultValue={f.category}>
                    <option value="">Any type</option><option value="unclassified">Unclassified</option>
                    {MISTAKE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                </Field>
                <Field label="Status" htmlFor="status">
                  <Select id="status" name="status" defaultValue={f.status}>
                    <option value="">Any status</option><option value="unrevised">Not revised</option><option value="revised">Revised</option><option value="fixed">Correct on retry</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="From" htmlFor="from"><Input id="from" name="from" type="date" defaultValue={f.from} /></Field>
                  <Field label="To" htmlFor="to"><Input id="to" name="to" type="date" defaultValue={f.to} /></Field>
                </div>
              </>
            ) : null}
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button type="submit" className={buttonClass("primary", "sm")}>Filter</button>
              <Link href={`/mistakes/?tab=${tab}`} className={buttonClass("ghost", "sm")}>Reset</Link>
            </div>
          </form>

          {pageRows.length ? (
            <ul className="space-y-3">
              {pageRows.map(({ id, m }) => {
                const e = data.idx.get(id);
                return (
                  <li key={id} className="rounded-2xl border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-subtle">{e?.code ?? "Unpublished"}</span>
                      {e ? <Badge tone={difficultyTone(e.difficulty)} className="capitalize">{e.difficulty}</Badge> : null}
                      {m?.retry_correct ? <Badge tone="success"><CheckCircle2 className="h-3 w-3" /> Fixed on retry</Badge> : null}
                      {m ? <span className="ml-auto text-xs text-muted">Wrong {m.wrong_count}× · last {formatDate(m.last_wrong_at, { day: "numeric", month: "short" })}</span> : (
                        <button className="ml-auto text-xs text-muted hover:text-danger" onClick={() => sb().from("bookmarks").delete().eq("user_id", uid).eq("question_id", id).then(reload)}>Remove</button>
                      )}
                    </div>
                    <Link href={`/question/?id=${id}`} className="mt-2 block hover:opacity-90">
                      {html?.get(id) ? <Html html={html.get(id)!} className="line-clamp-3 text-sm" /> : <p className="line-clamp-3 text-sm">{e?.snippet ?? "This question is no longer published."}</p>}
                    </Link>
                    {m ? (
                      <div className="mt-3 border-t border-line pt-3">
                        <MistakeControls userId={uid} questionId={id} category={m.category} revised={m.revised} note={m.note} onRemoved={reload} />
                        <Link href={`/question/?id=${id}`} className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline dark:text-accent"><RotateCcw className="h-3 w-3" /> Retry & view solution</Link>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : tab === "mistakes" ? (
            <EmptyState icon={<NotebookPen className="h-5 w-5" />} title={data.mistakes.length ? "No mistakes match these filters" : "Your mistake book is empty"} description={data.mistakes.length ? "Try clearing a filter." : "Wrong answers from practice and mocks will collect here automatically."} />
          ) : <EmptyState icon={<BookMarked className="h-5 w-5" />} title="No bookmarks yet" description="Tap the bookmark icon on any question to save it here." />}

          {pages > 1 ? (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
              {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={link(page - 1)}>Previous</Link> : <span />}
              <span className="text-muted">Page {page} of {pages}</span>
              {page < pages ? <Link className={buttonClass("secondary", "sm")} href={link(page + 1)}>Next</Link> : <span />}
            </nav>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardContent>
              <p className="mb-3 font-semibold">Revision session</p>
              <SubmitForm
                submitLabel={<><RotateCcw className="h-4 w-4" /> Start revision</>}
                pendingLabel="Preparing…"
                buttonClassName="mt-3 w-full"
                onSubmit={async (fd) => {
                  const id = await api.createRevision({ source: String(fd.get("source")), count: Number(fd.get("count")), mode: String(fd.get("mode")), exam });
                  router.push(`/practice/session/?id=${id}`);
                }}
              >
                <div className="space-y-3">
                  <Field label="Questions from" htmlFor="source">
                    <Select id="source" name="source" defaultValue="unrevised">
                      <option value="unrevised">Unrevised mistakes</option><option value="mistakes">All mistakes</option><option value="bookmarks">Bookmarks</option><option value="attempted">Previously attempted</option>
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Count" htmlFor="count"><Select id="count" name="count" defaultValue="10">{[5, 10, 15, 20].map((n) => <option key={n}>{n}</option>)}</Select></Field>
                    <Field label="Mode" htmlFor="mode"><Select id="mode" name="mode" defaultValue="practice"><option value="practice">Practice</option><option value="test">Test</option></Select></Field>
                  </div>
                </div>
              </SubmitForm>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <p className="font-semibold">Weak topics</p>
              {error ? <p className="text-xs text-danger">{error}</p> : null}
              {weak.length ? (
                <>
                  <ul className="space-y-1.5 text-sm">{weak.map((w) => <li key={w.chapterId} className="flex justify-between"><span className="truncate">{w.chapter}</span><span className="font-mono text-xs text-muted">{w.accuracy}%</span></li>)}</ul>
                  <Button variant="soft" className="w-full" disabled={pending !== null}
                    onClick={() => start("weak", async () => `/practice/session/?id=${await api.createRevision({ source: "weak", count: 15, exam, chapters: weak.map((w) => w.chapterId) })}`)}>
                    {pending ? "Preparing…" : "Revise weak chapters"}
                  </Button>
                </>
              ) : <p className="text-sm text-muted">No weak chapters detected yet.</p>}
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}

export default function MistakesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Mistakes />
    </Suspense>
  );
}
