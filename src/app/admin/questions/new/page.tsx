import { QuestionEditor } from "@/components/admin/question-editor";
import { PageHeader } from "@/components/ui/misc";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSyllabus } from "@/lib/syllabus";

export const metadata = { title: "New question" };

export default async function NewQuestionPage() {
  const syllabus = await loadSyllabus(createAdminClient());
  return (
    <>
      <PageHeader title="New question" description="Questions start as drafts. Publish them once they've been reviewed." />
      <QuestionEditor syllabus={syllabus} />
    </>
  );
}
