import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Solver, type SolverResult } from "@/components/practice/solver";
import { requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAnswerKeys, loadClientQuestions, loadSolutions, renderQuestion } from "@/lib/questions";
import { renderMath } from "@/lib/render-math";
import { evaluate, formatAnswer, questionRule } from "@/lib/scoring";
import type { StudentResponse } from "@/lib/types";

export const metadata: Metadata = { title: "Practice session" };

export default async function PracticeSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStudent();
  const supabase = await createClient();
  const { data: session } = await supabase.from("practice_sessions").select("*").eq("id", id).maybeSingle();
  if (!session) notFound();

  const ids = session.question_ids as string[];
  const questions = await loadClientQuestions(supabase, ids);
  const { data: attempts } = await supabase
    .from("practice_attempts")
    .select("question_id, response, is_correct, marks, created_at")
    .eq("user_id", user.id)
    .eq("session_id", id)
    .order("created_at", { ascending: true });
  const { data: bm } = await supabase.from("bookmarks").select("question_id").eq("user_id", user.id).in("question_id", ids);

  const latest = new Map<string, { response: StudentResponse; is_correct: boolean | null; marks: number }>();
  for (const a of attempts ?? []) latest.set(a.question_id as string, { response: a.response as StudentResponse, is_correct: a.is_correct, marks: Number(a.marks) });

  const completedTest = session.mode === "test" && Boolean(session.completed_at);
  const needKeys = session.mode === "practice" ? [...latest.keys()] : completedTest ? ids : [];
  const [keys, sols] = await Promise.all([loadAnswerKeys(needKeys), loadSolutions(needKeys)]);

  const initial: Record<string, { response: StudentResponse; result: SolverResult | null }> = {};
  for (const q of questions) {
    const a = latest.get(q.id);
    const key = keys.get(q.id);
    let result: SolverResult | null = null;
    if (key && (a || completedTest)) {
      const ev = a ? evaluate(q.qtype, key, a.response, questionRule(q.marks, q.negative_marks, q.qtype)) : null;
      result = {
        isCorrect: a ? a.is_correct : null,
        partial: ev?.partial ?? false,
        marks: a ? a.marks : 0,
        correctOptions: key.correct_options,
        correctText: formatAnswer(q.qtype, key),
        solutionHtml: renderMath(sols.get(q.id) ?? ""),
      };
    }
    initial[q.id] = { response: a?.response ?? {}, result };
  }

  const attempted = [...latest.values()];
  const correct = attempted.filter((a) => a.is_correct).length;

  return (
    <>
      {completedTest ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          {[
            ["Score", `${session.score ?? 0} / ${session.max_score ?? 0}`],
            ["Correct", `${correct}`],
            ["Incorrect", `${attempted.length - correct}`],
            ["Unattempted", `${ids.length - attempted.length}`],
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
          sessionId={id}
          mode={session.mode}
          title={session.title}
          questions={questions.map(renderQuestion)}
          initial={initial}
          completed={completedTest}
          bookmarked={(bm ?? []).map((b) => b.question_id as string)}
          backHref="/practice"
        />
      ) : (
        <p className="text-muted">The questions in this session are no longer available.</p>
      )}
    </>
  );
}
