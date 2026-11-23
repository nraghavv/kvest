"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QuestionEditor } from "@/components/admin/question-editor";
import { PageHeader } from "@/components/ui/misc";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { adminSyllabus, loadQuestionForEdit } from "@/lib/admin";
import { useAsync } from "@/lib/use-async";

function Editor() {
  const id = useSearchParams().get("id");
  const { data, error } = useAsync(async () => {
    const [syllabus, q] = await Promise.all([adminSyllabus(), id ? loadQuestionForEdit(id) : Promise.resolve(null)]);
    if (id && !q) throw new Error("Question not found.");
    return { syllabus, q };
  }, [id]);
  if (error) return <ErrorBox message={error} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader
        title={data.q ? `Edit ${data.q.code}` : "New question"}
        description={data.q?.is_sample ? "This is a sample question (not a PYQ)." : "Questions start as drafts. Publish them once they've been reviewed."}
      />
      <QuestionEditor key={id ?? "new"} syllabus={data.syllabus} initial={data.q ?? undefined} />
    </>
  );
}

export default function QuestionEditorPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Editor />
    </Suspense>
  );
}
