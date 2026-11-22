import { notFound } from "next/navigation";
import { QuestionEditor } from "@/components/admin/question-editor";
import { PageHeader } from "@/components/ui/misc";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSyllabus } from "@/lib/syllabus";
import type { QuestionPayload } from "@/actions/admin";

export const metadata = { title: "Edit question" };

export default async function EditQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  const [{ data: q }, syllabus] = await Promise.all([
    admin.from("questions").select("*, question_options(label, body, sort_order), question_answers(correct_options, numeric_value, numeric_tolerance), question_solutions(body)").eq("id", id).maybeSingle(),
    loadSyllabus(admin),
  ]);
  if (!q) notFound();
  const ans = (Array.isArray(q.question_answers) ? q.question_answers[0] : q.question_answers) as { correct_options: string[]; numeric_value: number | null; numeric_tolerance: number } | null;
  const sol = (Array.isArray(q.question_solutions) ? q.question_solutions[0] : q.question_solutions) as { body: string } | null;
  const initial: QuestionPayload & { id: string; code: string } = {
    id: q.id,
    code: q.code,
    subjectId: q.subject_id,
    chapterId: q.chapter_id,
    topicId: q.topic_id,
    exams: q.exams,
    difficulty: q.difficulty,
    qtype: q.qtype,
    statement: q.statement,
    imageUrl: q.image_url,
    options: ((q.question_options ?? []) as { label: string; body: string; sort_order: number }[]).sort((a, b) => a.sort_order - b.sort_order).map((o) => ({ label: o.label, body: o.body })),
    correct: ans?.correct_options ?? [],
    numericValue: ans?.numeric_value === null || ans?.numeric_value === undefined ? null : Number(ans.numeric_value),
    tolerance: Number(ans?.numeric_tolerance ?? 0),
    marks: Number(q.marks),
    negativeMarks: Number(q.negative_marks),
    source: q.source,
    year: q.year,
    tags: q.tags ?? [],
    status: q.status,
    solution: sol?.body ?? "",
  };
  return (
    <>
      <PageHeader title={`Edit ${q.code}`} description={q.is_sample ? "This is a sample question (not a PYQ)." : undefined} />
      <QuestionEditor syllabus={syllabus} initial={initial} />
    </>
  );
}
