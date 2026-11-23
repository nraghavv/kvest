"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { LinkButton, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, difficultyTone } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { adminSyllabus } from "@/lib/admin";
import { qtypeLabel } from "@/lib/exams";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

const PAGE = 25;
type Row = { id: string; code: string; statement: string; status: "draft" | "review" | "published"; difficulty: string; qtype: string; is_sample: boolean; subject_id: string; chapter_id: string };

function RowActions({ row, onChange }: { row: Row; onChange: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-1.5">
      <select
        aria-label="Status" defaultValue={row.status}
        onChange={async (e) => {
          const { error } = await sb().from("questions").update({ status: e.target.value }).eq("id", row.id);
          if (error) setError(error.message);
        }}
        className="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
      >
        <option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option>
      </select>
      {confirm ? (
        <button className="h-8 rounded-lg bg-danger-soft px-2 text-xs text-danger" onClick={async () => {
          const { error } = await sb().from("questions").delete().eq("id", row.id);
          if (error) setError(/foreign|violates/i.test(error.message) ? "Used in a mock test — unpublish it instead." : error.message);
          else onChange();
          setConfirm(false);
        }}>Confirm delete</button>
      ) : (
        <button aria-label="Delete question" onClick={() => setConfirm(true)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>
      )}
      {error ? <span className="max-w-48 text-[11px] text-danger">{error}</span> : null}
    </div>
  );
}

function Questions() {
  const sp = useSearchParams();
  const router = useRouter();
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const status = sp.get("status") ?? "";
  const family = sp.get("family") ?? "";
  const term = (sp.get("q") ?? "").trim().slice(0, 80);
  const { data, reload } = useAsync(async () => {
    const syl = await adminSyllabus();
    let q = sb().from("questions").select("id, code, statement, status, difficulty, qtype, is_sample, subject_id, chapter_id", { count: "exact" })
      .order("updated_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
    if (["draft", "review", "published"].includes(status)) q = q.eq("status", status);
    if (family === "jee" || family === "neet") q = q.in("subject_id", syl.filter((s) => s.family === family).map((s) => s.id));
    if (term) q = /^kq-\d+$/i.test(term) ? q.eq("code", term.toUpperCase()) : q.ilike("statement", `%${term}%`);
    const { data, count, error } = await q;
    if (error) throw new Error(error.message);
    const names = new Map(syl.flatMap((s) => s.chapters.map((c) => [c.id, `${s.family.toUpperCase()} · ${s.name} · ${c.name}`] as const)));
    return { rows: (data ?? []) as Row[], count: count ?? 0, names };
  }, [page, status, family, term]);
  if (!data) return <PageSkeleton />;
  const pages = Math.max(1, Math.ceil(data.count / PAGE));
  const link = (p: number) => `/admin/questions/?${new URLSearchParams(Object.entries({ ...Object.fromEntries(sp.entries()), page: String(p) }).filter(([, v]) => v))}`;
  return (
    <>
      <PageHeader title="Questions" description={`${data.count} questions`} actions={<LinkButton href="/admin/question/"><Plus className="h-4 w-4" /> New question</LinkButton>} />
      <form className="mb-4 flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault();
        router.push(`/admin/questions/?${new URLSearchParams([...new FormData(e.currentTarget).entries()].filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`);
      }}>
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input name="q" defaultValue={term} placeholder="Search text or code" className="pl-9" />
        </div>
        <Select name="status" defaultValue={status} className="w-36"><option value="">Any status</option><option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option></Select>
        <Select name="family" defaultValue={family} className="w-32"><option value="">JEE & NEET</option><option value="jee">JEE</option><option value="neet">NEET</option></Select>
        <button className={buttonClass("secondary")} type="submit">Filter</button>
      </form>
      {data.rows.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {data.rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <Link href={`/admin/question/?id=${r.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-subtle">{r.code}</span>
                  <Badge tone={r.status === "published" ? "success" : r.status === "review" ? "blue" : "neutral"} className="capitalize">{r.status}</Badge>
                  <Badge tone={difficultyTone(r.difficulty)} className="capitalize">{r.difficulty}</Badge>
                  <Badge>{qtypeLabel(r.qtype)}</Badge>
                  {r.is_sample ? <Badge tone="warning">Sample</Badge> : null}
                  <span className="text-xs text-muted">{data.names.get(r.chapter_id)}</span>
                </div>
                <p className="mt-1 line-clamp-1 font-mono text-xs text-muted">{r.statement}</p>
              </Link>
              <RowActions row={r} onChange={reload} />
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No questions found" action={<LinkButton href="/admin/question/">Write one</LinkButton>} />}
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

export default function AdminQuestionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Questions />
    </Suspense>
  );
}
