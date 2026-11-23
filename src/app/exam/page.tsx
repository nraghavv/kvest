"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExamRunner, type ExamQuestion } from "@/components/mock/exam-runner";
import { ErrorBox } from "@/components/ui/state";
import { api } from "@/lib/api";
import { FullPageSpinner, RequireAuth } from "@/lib/auth-context";
import { loadRendered } from "@/lib/content";
import { invalidateOverview } from "@/lib/overview";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import type { StudentResponse } from "@/lib/types";

type Saved = Record<string, { r: StudentResponse; s: string; t: number }>;

function Exam() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { data, error } = useAsync(async () => {
    const { data: a, error } = await sb().from("mock_attempts").select("id, status, deadline_at, responses, mock_test_id").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!a) throw new Error("Test not found.");
    if (a.status === "submitted") return { redirect: true as const };
    let serverNow: number;
    try {
      serverNow = Number(await api.saveMock(id, [])); // also confirms the test is still open
    } catch {
      await api.submitMock(id, true).catch(() => {});
      invalidateOverview();
      return { redirect: true as const };
    }
    const [{ data: mock }, { data: mtq }] = await Promise.all([
      sb().from("mock_tests").select("title, marking").eq("id", a.mock_test_id).single(),
      sb().from("mock_test_questions").select("question_id, position, section").eq("mock_test_id", a.mock_test_id).order("position"),
    ]);
    const order = (mtq ?? []).map((r) => r.question_id as string);
    const section = new Map((mtq ?? []).map((r) => [r.question_id as string, (r.section as string) ?? ""]));
    const questions: ExamQuestion[] = (await loadRendered(order)).map((q) => ({ ...q, section: section.get(q.id) ?? "" }));
    const saved = (a.responses ?? {}) as Saved;
    const initial = Object.fromEntries(
      Object.entries(saved).map(([qid, v]) => [qid, { response: v.r ?? {}, state: (v.s as "not_visited") ?? "not_answered", time: Number(v.t ?? 0) }])
    );
    return { redirect: false as const, a, mock: mock!, questions, initial, serverNow };
  }, [id]);

  useEffect(() => {
    if (data?.redirect) router.replace(`/mocks/result/?id=${id}`);
  }, [data, id, router]);

  if (error) return <div className="p-6"><ErrorBox message={error} /></div>;
  if (!data || data.redirect) return <FullPageSpinner />;
  if (!data.questions.length) return <div className="p-6"><ErrorBox message="The questions in this test are no longer available." /></div>;
  return (
    <ExamRunner
      attemptId={id}
      title={data.mock.title}
      questions={data.questions}
      initial={data.initial}
      deadline={new Date(data.a.deadline_at).getTime()}
      serverNow={data.serverNow}
      marking={data.mock.marking}
    />
  );
}

export default function ExamPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<FullPageSpinner />}>
        <Exam />
      </Suspense>
    </RequireAuth>
  );
}
