import { addSyllabusItemAction } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { SyllabusItem } from "@/components/admin/syllabus-item";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/misc";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSyllabus } from "@/lib/syllabus";

export const metadata = { title: "Syllabus" };

export default async function SyllabusPage() {
  const syllabus = await loadSyllabus(createAdminClient());
  return (
    <>
      <PageHeader title="Syllabus" description="Subjects, chapters and topics live in the database so they can change without a code release." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {(["jee", "neet"] as const).map((fam) => (
            <Card key={fam}>
              <CardContent>
                <p className="mb-3 font-mono text-xs uppercase tracking-wider text-primary dark:text-accent">{fam}</p>
                <div className="space-y-4">
                  {syllabus.filter((s) => s.family === fam).map((s) => (
                    <div key={s.id}>
                      <SyllabusItem level="subject" id={s.id} name={s.name} className="font-semibold" />
                      <ul className="mt-1 space-y-1 border-l border-line pl-4">
                        {s.chapters.map((c) => (
                          <li key={c.id} className="text-sm">
                            <SyllabusItem level="chapter" id={c.id} name={c.name} />
                            <span className="ml-1 font-mono text-[10px] text-subtle">{c.slug}</span>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 pl-3 text-xs text-muted">
                              {c.topics.map((t) => <SyllabusItem key={t.id} level="topic" id={t.id} name={t.name} />)}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add subject</p>
            <ActionForm action={addSyllabusItemAction} submitLabel="Add subject" buttonClassName="mt-3">
              <input type="hidden" name="level" value="subject" />
              <div className="space-y-3">
                <Field label="Exam family" htmlFor="family"><Select id="family" name="family"><option value="jee">JEE</option><option value="neet">NEET</option></Select></Field>
                <Field label="Name" htmlFor="sname"><Input id="sname" name="name" required /></Field>
              </div>
            </ActionForm>
          </CardContent></Card>
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add chapter</p>
            <ActionForm action={addSyllabusItemAction} submitLabel="Add chapter" buttonClassName="mt-3">
              <input type="hidden" name="level" value="chapter" />
              <div className="space-y-3">
                <Field label="Subject" htmlFor="cparent"><Select id="cparent" name="parentId">{syllabus.map((s) => <option key={s.id} value={s.id}>{s.family.toUpperCase()} · {s.name}</option>)}</Select></Field>
                <Field label="Name" htmlFor="cname"><Input id="cname" name="name" required /></Field>
              </div>
            </ActionForm>
          </CardContent></Card>
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add topic</p>
            <ActionForm action={addSyllabusItemAction} submitLabel="Add topic" buttonClassName="mt-3">
              <input type="hidden" name="level" value="topic" />
              <div className="space-y-3">
                <Field label="Chapter" htmlFor="tparent">
                  <Select id="tparent" name="parentId">
                    {syllabus.map((s) => (
                      <optgroup key={s.id} label={`${s.family.toUpperCase()} · ${s.name}`}>
                        {s.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                <Field label="Name" htmlFor="tname"><Input id="tname" name="name" required /></Field>
              </div>
            </ActionForm>
          </CardContent></Card>
        </div>
      </div>
    </>
  );
}
