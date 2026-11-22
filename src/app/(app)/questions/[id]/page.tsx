import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Solver } from "@/components/practice/solver";
import { RevealSolution } from "@/components/practice/reveal-solution";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadClientQuestions, renderQuestion } from "@/lib/questions";
import { formatResponse } from "@/lib/scoring";
import { formatDateTime } from "@/lib/utils";
import { formatDuration } from "@/lib/analytics";
import type { StudentResponse } from "@/lib/types";

export const metadata: Metadata = { title: "Question" };

export default async function QuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStudent();
  const supabase = await createClient();
  const [q] = await loadClientQuestions(supabase, [id]);
  if (!q) notFound();
  const [{ data: attempts }, { data: bm }] = await Promise.all([
    supabase.from("practice_attempts").select("id, response, is_correct, marks, time_spent_sec, source, created_at").eq("user_id", user.id).eq("question_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("bookmarks").select("question_id").eq("user_id", user.id).eq("question_id", id),
  ]);

  return (
    <div className="space-y-6">
      <Solver
        sessionId={null}
        mode="practice"
        title={`Question ${q.code}`}
        questions={[renderQuestion(q)]}
        initial={{}}
        bookmarked={(bm ?? []).map((b) => b.question_id as string)}
        backHref="/questions"
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <RevealSolution questionId={id} />
        <Card>
          <CardContent>
            <p className="mb-3 text-sm font-semibold">Your previous attempts</p>
            {attempts?.length ? (
              <ul className="space-y-2 text-sm">
                {attempts.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2">
                    <Badge tone={a.is_correct ? "success" : a.is_correct === false ? "danger" : "neutral"}>{a.is_correct ? "Correct" : a.is_correct === false ? "Wrong" : "Skipped"}</Badge>
                    <span className="font-mono text-xs">{formatResponse(q.qtype, a.response as StudentResponse)}</span>
                    <span className="text-xs capitalize text-muted">{a.source}</span>
                    <span className="ml-auto text-xs text-muted">{formatDuration(a.time_spent_sec)} · {formatDateTime(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">You haven&apos;t attempted this question yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
