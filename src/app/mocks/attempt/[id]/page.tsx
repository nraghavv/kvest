import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamRunner, type ExamQuestion } from "@/components/mock/exam-runner";
import { requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeMockAttempt, GRACE_SECONDS } from "@/lib/mock-engine";
import { loadClientQuestions, renderQuestion } from "@/lib/questions";
import { getRenderedQuestions } from "@/lib/question-cache";
import type { MarkingScheme, StudentResponse } from "@/lib/types";

export const metadata: Metadata = { title: "Mock test in progress" };
export const dynamic = "force-dynamic";

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStudent();
  const supabase = await createClient();
  const { data: attempt } = await supabase
    .from("mock_attempts")
    .select("id, status, deadline_at, mock_test_id, mock_tests(title, marking)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!attempt) notFound();
  if (attempt.status === "submitted") redirect(`/mocks/result/${id}`);
  const deadline = new Date(attempt.deadline_at).getTime();
  if (Date.now() > deadline + GRACE_SECONDS * 1000) {
    await finalizeMockAttempt(id, user.id, { auto: true });
    redirect(`/mocks/result/${id}`);
  }

  // Ownership verified above; the admin client keeps questions available even if one is unpublished mid-test.
  const admin = createAdminClient();
  const [{ data: mtq }, { data: responses }] = await Promise.all([
    admin.from("mock_test_questions").select("question_id, position, section").eq("mock_test_id", attempt.mock_test_id).order("position"),
    supabase.from("mock_responses").select("question_id, response, state, time_spent_sec").eq("attempt_id", id),
  ]);
  const order = (mtq ?? []).map((r) => r.question_id as string);
  const sectionOf = new Map((mtq ?? []).map((r) => [r.question_id as string, (r.section as string) ?? ""]));
  // Published questions come from the shared render cache; anything unpublished mid-test is loaded directly.
  const cached = await getRenderedQuestions(order);
  const have = new Set(cached.map((q) => q.id));
  const missing = order.filter((id) => !have.has(id));
  const extra = missing.length ? (await loadClientQuestions(admin, missing)).map(renderQuestion) : [];
  const byId = new Map([...cached, ...extra].map((q) => [q.id, q]));
  const examQuestions: ExamQuestion[] = order.filter((id) => byId.has(id)).map((id) => ({ ...byId.get(id)!, section: sectionOf.get(id) ?? "" }));
  const initial = Object.fromEntries(
    (responses ?? []).map((r) => [
      r.question_id as string,
      { response: (r.response ?? {}) as StudentResponse, state: r.state as "not_visited", time: Number(r.time_spent_sec ?? 0) },
    ])
  );
  const mt = attempt.mock_tests as unknown as { title: string; marking: MarkingScheme };

  return (
    <ExamRunner
      attemptId={id}
      title={mt.title}
      questions={examQuestions}
      initial={initial}
      deadline={deadline}
      serverNow={Date.now()}
      marking={mt.marking as unknown as Record<string, { correct: number; wrong: number; partial?: number }>}
    />
  );
}
