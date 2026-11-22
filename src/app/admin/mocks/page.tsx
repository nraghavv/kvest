import { createOfficialMockAction, updateTemplateAction } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/misc";
import { examLabel } from "@/lib/exams";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSyllabus } from "@/lib/syllabus";

export const metadata = { title: "Mocks & templates" };

export default async function AdminMocksPage() {
  const admin = createAdminClient();
  const [{ data: templates }, { data: mocks }, syllabus] = await Promise.all([
    admin.from("exam_templates").select("*").order("exam"),
    admin.from("mock_tests").select("id, title, exam, kind, duration_minutes, is_published, created_at, mock_test_questions(count)").is("owner_id", null).neq("kind", "daily").order("created_at", { ascending: false }).limit(50),
    loadSyllabus(admin),
  ]);
  return (
    <>
      <PageHeader title="Mocks & exam templates" description="Templates define section patterns, duration and marking. Official patterns change — edit them here rather than in code." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold">Official mock tests</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {(mocks ?? []).map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.title}</p>
                  <p className="text-xs text-muted">{examLabel(m.exam)} · {m.kind} · {(m.mock_test_questions as { count: number }[])?.[0]?.count ?? 0} Q · {m.duration_minutes} min</p>
                </div>
                <PublishToggle id={m.id} published={m.is_published} />
              </li>
            ))}
            {!mocks?.length ? <li className="p-4 text-sm text-muted">No official mocks yet.</li> : null}
          </ul>

          <Card><CardContent>
            <p className="mb-3 font-semibold">Create an official mock</p>
            <ActionForm action={createOfficialMockAction} submitLabel="Create (unpublished)" pendingLabel="Building…" buttonClassName="mt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title" htmlFor="title"><Input id="title" name="title" required /></Field>
                <Field label="Template" htmlFor="templateId"><Select id="templateId" name="templateId">{(templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
                <Field label="Type" htmlFor="kind"><Select id="kind" name="kind"><option value="full">Full length (template pattern)</option><option value="subject">Subject-wise</option><option value="chapter">Chapter-wise</option><option value="custom">Custom</option></Select></Field>
                <Field label="Questions (non-full)" htmlFor="count"><Input id="count" name="count" type="number" min={1} max={300} defaultValue={30} /></Field>
                <SyllabusSelect syllabus={syllabus} showTopic={false} allLabel="Any" />
                <Field label="Duration override (min)" htmlFor="duration"><Input id="duration" name="duration" type="number" min={5} max={600} placeholder="Template default" /></Field>
                <div className="sm:col-span-2"><Field label="Description" htmlFor="description"><Input id="description" name="description" maxLength={500} /></Field></div>
              </div>
            </ActionForm>
          </CardContent></Card>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-semibold">Exam templates</h2>
          {(templates ?? []).map((t) => (
            <Card key={t.id}><CardContent>
              <div className="mb-3 flex items-center gap-2"><p className="font-medium">{t.name}</p><Badge>{examLabel(t.exam)}</Badge></div>
              <ActionForm action={updateTemplateAction} submitLabel="Save template" variant="secondary" size="sm" buttonClassName="mt-3">
                <input type="hidden" name="id" value={t.id} />
                <div className="space-y-3">
                  <Field label="Duration (minutes)" htmlFor={`d-${t.id}`}><Input id={`d-${t.id}`} name="duration" type="number" defaultValue={t.duration_minutes} /></Field>
                  <Field label="Sections (JSON)" htmlFor={`s-${t.id}`}><Textarea id={`s-${t.id}`} name="sections" rows={4} className="font-mono text-xs" defaultValue={JSON.stringify(t.sections, null, 1)} /></Field>
                  <Field label="Marking (JSON)" htmlFor={`m-${t.id}`}><Textarea id={`m-${t.id}`} name="marking" rows={4} className="font-mono text-xs" defaultValue={JSON.stringify(t.marking, null, 1)} /></Field>
                  <Field label="Instructions" htmlFor={`i-${t.id}`}><Textarea id={`i-${t.id}`} name="instructions" rows={3} defaultValue={t.instructions ?? ""} /></Field>
                </div>
              </ActionForm>
            </CardContent></Card>
          ))}
        </div>
      </div>
    </>
  );
}
