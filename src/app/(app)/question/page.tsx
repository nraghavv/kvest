"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Solver } from "@/components/practice/solver";
import { RevealSolution } from "@/components/practice/reveal-solution";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { loadRendered } from "@/lib/content";
import { useAsync } from "@/lib/use-async";

function QuestionView() {
  const id = useSearchParams().get("id") ?? "";
  const { data, error, loading } = useAsync(async () => {
    const [[q], status] = await Promise.all([loadRendered([id]), api.questionStatus([id]).catch(() => ({} as Record<string, { a: boolean; c: boolean; b: boolean }>))]);
    if (!q) throw new Error("This question isn't available. It may have been unpublished.");
    return { q, st: status[id] };
  }, [id]);
  if (loading && !data) return <PageSkeleton />;
  if (error || !data) return <ErrorBox message={error ?? "Question not found."} />;
  const { q, st } = data;
  return (
    <div className="space-y-6">
      <Solver sessionId={null} mode="practice" title={`Question ${q.code}`} questions={[q]} initial={{}} bookmarked={st?.b ? [q.id] : []} backHref="/questions/" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <RevealSolution questionId={q.id} qtype={q.qtype} />
        <Card>
          <CardContent>
            <p className="mb-2 text-sm font-semibold">Your history with this question</p>
            {st?.a ? (
              <p className="flex items-center gap-2 text-sm">
                {st.c ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-danger" />}
                You&apos;ve answered this before — your last answer was {st.c ? "correct" : "incorrect"}.
              </p>
            ) : <p className="text-sm text-muted">You haven&apos;t attempted this question yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function QuestionPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <QuestionView />
    </Suspense>
  );
}
