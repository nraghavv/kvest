"use client";

import { SyllabusItem } from "@/components/admin/syllabus-item";
import { SubmitForm } from "@/components/submit-form";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { adminSyllabus } from "@/lib/admin";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export default function SyllabusPage() {
  const { data: syllabus, reload } = useAsync(adminSyllabus, []);
  if (!syllabus) return <PageSkeleton />;
  async function add(level: "subjects" | "chapters" | "topics", fd: FormData, extra: Record<string, unknown>) {
    const name = String(fd.get("name") ?? "").trim();
    if (name.length < 2 || name.length > 80) throw new Error("Name must be 2–80 characters");
    const { error } = await sb().from(level).insert({ name, slug: slugify(name), sort_order: 99, ...extra });
    if (error) throw new Error(/duplicate/i.test(error.message) ? "That name already exists here" : error.message);
    await reload();
    return `Added “${name}”.`;
  }
  return (
    <>
      <PageHeader title="Syllabus" description="Subjects, chapters and topics live in the database so they can change without a code release. Students see changes after the next “Publish to students”." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {(["jee", "neet"] as const).map((fam) => (
            <Card key={fam}><CardContent>
              <p className="mb-3 font-mono text-xs uppercase tracking-wider text-primary dark:text-accent">{fam}</p>
              <div className="space-y-4">
                {syllabus.filter((s) => s.family === fam).map((s) => (
                  <div key={s.id}>
                    <SyllabusItem level="subject" id={s.id} name={s.name} className="font-semibold" onChange={reload} />
                    <ul className="mt-1 space-y-1 border-l border-line pl-4">
                      {s.chapters.map((c) => (
                        <li key={c.id} className="text-sm">
                          <SyllabusItem level="chapter" id={c.id} name={c.name} onChange={reload} />
                          <span className="ml-1 font-mono text-[10px] text-subtle">{c.slug}</span>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 pl-3 text-xs text-muted">
                            {c.topics.map((t) => <SyllabusItem key={t.id} level="topic" id={t.id} name={t.name} onChange={reload} />)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </CardContent></Card>
          ))}
        </div>
        <div className="space-y-4">
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add subject</p>
            <SubmitForm submitLabel="Add subject" buttonClassName="mt-3" onSubmit={(fd) => add("subjects", fd, { family: fd.get("family") })}>
              <div className="space-y-3">
                <Field label="Exam family" htmlFor="family"><Select id="family" name="family"><option value="jee">JEE</option><option value="neet">NEET</option></Select></Field>
                <Field label="Name" htmlFor="sname"><Input id="sname" name="name" required /></Field>
              </div>
            </SubmitForm>
          </CardContent></Card>
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add chapter</p>
            <SubmitForm submitLabel="Add chapter" buttonClassName="mt-3" onSubmit={(fd) => add("chapters", fd, { subject_id: fd.get("parentId") })}>
              <div className="space-y-3">
                <Field label="Subject" htmlFor="cparent"><Select id="cparent" name="parentId">{syllabus.map((s) => <option key={s.id} value={s.id}>{s.family.toUpperCase()} · {s.name}</option>)}</Select></Field>
                <Field label="Name" htmlFor="cname"><Input id="cname" name="name" required /></Field>
              </div>
            </SubmitForm>
          </CardContent></Card>
          <Card><CardContent>
            <p className="mb-3 font-semibold">Add topic</p>
            <SubmitForm submitLabel="Add topic" buttonClassName="mt-3" onSubmit={(fd) => add("topics", fd, { chapter_id: fd.get("parentId") })}>
              <div className="space-y-3">
                <Field label="Chapter" htmlFor="tparent">
                  <Select id="tparent" name="parentId">
                    {syllabus.map((s) => <optgroup key={s.id} label={`${s.family.toUpperCase()} · ${s.name}`}>{s.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
                  </Select>
                </Field>
                <Field label="Name" htmlFor="tname"><Input id="tname" name="name" required /></Field>
              </div>
            </SubmitForm>
          </CardContent></Card>
        </div>
      </div>
    </>
  );
}
