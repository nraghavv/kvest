"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, ShieldCheck, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { ErrorBox } from "@/components/ui/state";
import { adminApi, loginOf, pct, relDay, type AdminStudentRow } from "@/lib/admin-api";
import { examLabel } from "@/lib/exams";

const SORTS = [
  ["joined", "Newest"],
  ["active", "Recently active"],
  ["answered", "Most answered"],
  ["mock_avg", "Best mock average"],
  ["name", "Name"],
] as const;

const PAGE = 50;

export default function AdminStudentsPage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<string>("joined");
  const [rows, setRows] = useState<AdminStudentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    adminApi
      .students(query, PAGE, 0, sort)
      .then((r) => {
        if (!live) return;
        setRows(r.rows);
        setTotal(r.total);
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [query, sort]);

  const more = async () => {
    setLoading(true);
    try {
      const r = await adminApi.students(query, PAGE, rows.length, sort);
      setRows((x) => [...x, ...r.rows]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin" title="Students" description={`${total} account${total === 1 ? "" : "s"}. Open a student to see their full results, reset their password or manage access.`} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, username or email" className="h-11 pl-11" aria-label="Search students" />
        </div>
        <div className="flex flex-wrap gap-2">
          {SORTS.map(([k, label]) => (
            <button key={k} type="button" className="choice choice-sm" aria-pressed={sort === k} onClick={() => setSort(k)}>{label}</button>
          ))}
        </div>
      </div>

      {error ? <ErrorBox message={error} /> : null}

      <Card className="overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-ink-800/60">
                <tr className="text-left">
                  {["Student", "Exam", "Joined", "Last active", "Answered", "Accuracy", "Mocks", "Mock avg"].map((h, i) => (
                    <th key={h} className={`label px-4 py-3 font-semibold ${i >= 4 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-t border-ink-700/60 hover:bg-ink-800/50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/student/?id=${s.id}`} className="flex items-center gap-3">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-navy-100">{(s.display_name || "?").charAt(0).toUpperCase()}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium text-white hover:underline">
                            {s.display_name}
                            {s.is_admin ? <ShieldCheck className="h-3.5 w-3.5 text-inf-300" aria-label="Admin" /> : null}
                          </span>
                          <span className="block truncate text-xs text-muted">{loginOf(s)}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">{s.target_exam ? <Badge tone="blue">{examLabel(s.target_exam as never)}</Badge> : <span className="text-xs text-muted">—</span>}</td>
                    <td className="px-4 py-3 text-xs text-muted">{relDay(s.joined)}</td>
                    <td className="px-4 py-3 text-xs text-muted">{s.last_active ? relDay(s.last_active) : "Never"}</td>
                    <td className="num px-4 py-3 text-right">{s.answered}</td>
                    <td className="num px-4 py-3 text-right">{s.answered ? `${pct(s.correct, s.answered)}%` : "—"}</td>
                    <td className="num px-4 py-3 text-right">{s.mocks}</td>
                    <td className="num px-4 py-3 text-right">{s.mock_avg != null ? `${s.mock_avg}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading students…</div>
        ) : (
          <EmptyState icon={<Users className="h-5 w-5" />} title={query ? "No students match that search" : "No students yet"} className="border-0" />
        )}
      </Card>

      {rows.length < total ? (
        <div className="flex justify-center">
          <Button variant="outline" disabled={loading} onClick={more}>{loading ? "Loading…" : `Show more (${total - rows.length} left)`}</Button>
        </div>
      ) : null}
    </div>
  );
}
