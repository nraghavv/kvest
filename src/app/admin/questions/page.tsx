import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { QuestionRowActions } from "@/components/admin/question-row-actions";
import { Html } from "@/components/html";
import { LinkButton, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { qtypeLabel } from "@/lib/exams";
import { renderMath } from "@/lib/render-math";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Questions" };
const PAGE = 25;

export default async function AdminQuestions({ searchParams }: { searchParams: Promise<{ status?: string; family?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const admin = createAdminClient();
  const page = Math.max(1, Number(sp.page) || 1);
  let query = admin
    .from("questions")
    .select("id, code, statement, status, difficulty, qtype, exams, is_sample, updated_at, subjects!inner(name, family), chapters(name)", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.status && ["draft", "review", "published"].includes(sp.status)) query = query.eq("status", sp.status);
  if (sp.family === "jee" || sp.family === "neet") query = query.eq("subjects.family", sp.family);
  const term = (sp.q ?? "").trim().slice(0, 80);
  if (term) query = /^kq-\d+$/i.test(term) ? query.eq("code", term.toUpperCase()) : query.textSearch("search", term, { type: "websearch", config: "english" });
  const { data, count } = await query;
  type R = { id: string; code: string; statement: string; status: "draft" | "review" | "published"; difficulty: string; qtype: string; exams: string[]; is_sample: boolean; subjects: { name: string; family: string }; chapters: { name: string } | null };
  const rows = (data ?? []) as unknown as R[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const link = (p: number) => `/admin/questions?${new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader title="Questions" description={`${count ?? 0} questions`} actions={<LinkButton href="/admin/questions/new"><Plus className="h-4 w-4" /> New question</LinkButton>} />
      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input name="q" defaultValue={term} placeholder="Search text or code" className="pl-9" />
        </div>
        <Select name="status" defaultValue={sp.status ?? ""} className="w-36"><option value="">Any status</option><option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option></Select>
        <Select name="family" defaultValue={sp.family ?? ""} className="w-32"><option value="">JEE & NEET</option><option value="jee">JEE</option><option value="neet">NEET</option></Select>
        <button className={buttonClass("secondary")} type="submit">Filter</button>
      </form>
      {rows.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <Link href={`/admin/questions/${r.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-subtle">{r.code}</span>
                  <Badge tone={r.status === "published" ? "success" : r.status === "review" ? "blue" : "neutral"} className="capitalize">{r.status}</Badge>
                  <Badge tone={difficultyTone(r.difficulty)} className="capitalize">{r.difficulty}</Badge>
                  <Badge>{qtypeLabel(r.qtype)}</Badge>
                  {r.is_sample ? <Badge tone="warning">Sample</Badge> : null}
                  <span className="text-xs text-muted">{r.subjects.family.toUpperCase()} · {r.subjects.name} · {r.chapters?.name}</span>
                </div>
                <Html html={renderMath(r.statement)} className="mt-1 line-clamp-1 text-sm" />
              </Link>
              <QuestionRowActions id={r.id} status={r.status} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No questions found" action={<LinkButton href="/admin/questions/new">Write one</LinkButton>} />
      )}
      {pages > 1 ? (
        <nav className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={link(page - 1)} className={buttonClass("secondary", "sm")}><ChevronLeft className="h-4 w-4" />Prev</Link> : <span />}
          <span className="text-muted">Page {page} / {pages}</span>
          {page < pages ? <Link href={link(page + 1)} className={buttonClass("secondary", "sm")}>Next<ChevronRight className="h-4 w-4" /></Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
