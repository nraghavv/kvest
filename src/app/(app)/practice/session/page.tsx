"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Solver, type SolverResult } from "@/components/practice/solver";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api, formatKey } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { loadRendered } from "@/lib/content";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import type { StudentResponse } from "@/lib/types";

type Res = Record<string, { r: StudentResponse; c: boolean | null; m: number; p: boolean }>;

function Session() {
  const id = useSearchParams().get("id") ?? "";
  const { session: auth } = useAuth();
  const { data, error, loading, reload } = useAsync(async () => {
    const { data: s, error } = await sb().from("practice_sessions").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!s) throw new Error("Session not found.");
    const ids = s.question_ids as string[];
    const results = (s.results ?? {}) as Res;
    const completedTest = s.mode === "test" && Boolean(s.completed_at);
    const [questions, keys, bm] = await Promise.all([
      loadRendered(ids),
      Object.keys(results).length || completedTest ? api.sessionKeys(id) : Promise.resolve({}),
      sb().from("bookmarks").select("question_id").eq("user_id", auth!.user.id).in("question_id", ids),
    ]);
    const initial: Record<string, { response: StudentResponse; result: SolverResult | null }> = {};
    for (const q of questions) {
      const r = results[q.id];
      const k = (keys as Record<string, { k: string[]; n: number | null; tol: number }>)[q.id];
      initial[q.id] = {
        response: r?.r ?? {},
        result: k && (r || completedTest)
          ? { isCorrect: r ? r.c : null, partial: r?.p ?? false, marks: r ? Number(r.m) : 0, correctOptions: k.k ?? [], correctText: formatKey(q.qtype, k) }
          : null,
      };
    }
    return { s, questions, initial, completedTest, results, bookmarked: (bm.data ?? []).map((b) => b.question_id as string) };
  }, [id]);

  if (loading && !data) return <PageSkeleton />;
  if (error || !data) return <ErrorBox message={error ?? "Could not load this session."} retry={reload} />;
  const { s, questions, initial, completedTest, results } = data;
  const answered = Object.values(results);
  const correct = answered.filter((a) => a.c).length;

  return (
    <>
      {completedTest ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          {[
            ["Score", `${s.score ?? 0} / ${s.max_score ?? 0}`],
            ["Correct", `${correct}`],
            ["Incorrect", `${answered.length - correct}`],
            ["Unattempted", `${(s.question_ids as string[]).length - answered.length}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs text-muted">{k}</p>
              <p className="mt-1 text-xl font-semibold tabular">{v}</p>
            </div>
          ))}
        </div>
      ) : null}
      {questions.length ? (
        <Solver
          key={completedTest ? "done" : "open"}
          sessionId={id}
          mode={s.mode}
          title={s.title}
          questions={questions}
          initial={initial}
          completed={completedTest}
          bookmarked={data.bookmarked}
          backHref="/practice/"
          onFinished={reload}
        />
      ) : <p className="text-muted">The questions in this session are no longer available.</p>}
    </>
  );
}

export default function SessionPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Session />
    </Suspense>
  );
}
