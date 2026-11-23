"use client";

import Papa from "papaparse";
import { Download } from "lucide-react";
import { SubmitForm } from "@/components/submit-form";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/misc";
import { adminSyllabus, saveQuestion, type QuestionPayload } from "@/lib/admin";

const TEMPLATE = `exam_family,subject_slug,chapter_slug,topic,exams,difficulty,qtype,statement,option_a,option_b,option_c,option_d,correct,numeric_answer,tolerance,solution,marks,negative_marks,source,year,tags,status
jee,physics,mechanics,Kinematics,jee_main;jee_advanced,easy,single,"A body starts from rest with acceleration $2\\ \\text{m/s}^2$. Its speed after $5\\ \\text{s}$ is:",$5$ m/s,$10$ m/s,$15$ m/s,$20$ m/s,B,,,"$v = at = 2 \\times 5 = 10$ m/s",4,1,Your source,,kinematics,draft
jee,mathematics,calculus,Integration,jee_main,medium,numerical,"Evaluate $\\int_0^1 2x\\,dx$.",,,,,,1,0,"$[x^2]_0^1 = 1$",4,1,Your source,,integration,draft
`;

const COLUMNS: [string, string][] = [
  ["exam_family", "jee or neet"],
  ["subject_slug / chapter_slug", "e.g. physics / mechanics (see Syllabus page)"],
  ["topic", "Optional topic name, must already exist"],
  ["exams", "Semicolon list: jee_main;jee_advanced;neet"],
  ["difficulty", "easy, medium or hard"],
  ["qtype", "single, multiple or numerical"],
  ["statement, option_a…option_f, solution", "Text with $LaTeX$"],
  ["correct", "A, or A;C for multiple-correct"],
  ["numeric_answer, tolerance", "For numerical questions"],
  ["marks, negative_marks", "Defaults 4 and 1"],
  ["source, year, tags", "Tags separated by ;"],
  ["status", "draft, review or published (optional)"],
];

export default function ImportPage() {
  return (
    <>
      <PageHeader title="Bulk import" description="Upload a CSV of questions. Every row is validated; rows with problems are skipped and listed." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent>
            <SubmitForm
              submitLabel="Import questions"
              pendingLabel="Importing…"
              buttonClassName="mt-4"
              onSubmit={async (fd) => {
                const file = fd.get("file");
                if (!(file instanceof File) || !file.size) throw new Error("Choose a CSV file");
                if (file.size > 2 * 1024 * 1024) throw new Error("CSV must be under 2 MB");
                const fallback = String(fd.get("status") ?? "draft");
                const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
                if (parsed.data.length > 1000) throw new Error("Import at most 1000 rows at a time");
                const syl = await adminSyllabus();
                const errors: string[] = [];
                let created = 0;
                for (const [i, raw] of parsed.data.entries()) {
                  const line = i + 2;
                  const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v ?? "").trim()]));
                  const subj = syl.find((s) => s.family === r.exam_family?.toLowerCase() && s.slug === r.subject_slug?.toLowerCase());
                  if (!subj) { errors.push(`Row ${line}: unknown subject ${r.exam_family}/${r.subject_slug}`); continue; }
                  const chap = subj.chapters.find((c) => c.slug === r.chapter_slug?.toLowerCase());
                  if (!chap) { errors.push(`Row ${line}: unknown chapter ${r.chapter_slug}`); continue; }
                  const topic = r.topic ? chap.topics.find((t) => t.name.toLowerCase() === r.topic.toLowerCase()) : null;
                  if (r.topic && !topic) { errors.push(`Row ${line}: unknown topic “${r.topic}” (create it first)`); continue; }
                  const split = (v?: string) => (v ? v.split(/[;|]/).map((s) => s.trim()).filter(Boolean) : []);
                  const qtype = (r.qtype || "single").toLowerCase() as QuestionPayload["qtype"];
                  const payload: QuestionPayload = {
                    subjectId: subj.id, chapterId: chap.id, topicId: topic?.id ?? null,
                    exams: split(r.exams).map((e) => e.toLowerCase()), difficulty: (r.difficulty || "medium").toLowerCase(), qtype,
                    statement: r.statement, imageUrl: r.image_url || null,
                    options: ["a", "b", "c", "d", "e", "f"].map((l) => ({ label: l.toUpperCase(), body: r[`option_${l}`] ?? "" })).filter((o) => o.body),
                    correct: split((r.correct || "").toUpperCase()),
                    numericValue: r.numeric_answer ? Number(r.numeric_answer) : null, tolerance: Number(r.tolerance || 0),
                    marks: Number(r.marks || 4), negativeMarks: Number(r.negative_marks || 1),
                    source: r.source || null, year: r.year ? Number(r.year) : null, tags: split(r.tags),
                    status: (["draft", "review", "published"].includes(r.status) ? r.status : fallback) as QuestionPayload["status"],
                    solution: r.solution || "",
                  };
                  try {
                    await saveQuestion(payload);
                    created++;
                  } catch (e) {
                    errors.push(`Row ${line}: ${e instanceof Error ? e.message : e}`);
                  }
                }
                const head = `Imported ${created} of ${parsed.data.length} rows.`;
                if (errors.length) throw new Error(`${head}\n${errors.slice(0, 15).join("\n")}${errors.length > 15 ? `\n…and ${errors.length - 15} more` : ""}`);
                return head;
              }}
            >
              <div className="space-y-4">
                <Field label="CSV file" htmlFor="file" hint="UTF-8, header row required, up to 1000 rows / 2 MB.">
                  <input id="file" name="file" type="file" accept=".csv,text/csv" required className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-fg" />
                </Field>
                <Field label="Default status (when the row has none)" htmlFor="status">
                  <Select id="status" name="status" defaultValue="draft"><option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option></Select>
                </Field>
              </div>
            </SubmitForm>
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="kvest-questions-template.csv" className="mt-6 inline-flex items-center gap-2 text-sm text-primary hover:underline dark:text-accent">
              <Download className="h-4 w-4" /> Download template CSV
            </a>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="mb-3 font-semibold">Columns</p>
            <dl className="space-y-2 text-sm">
              {COLUMNS.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3"><dt className="font-mono text-xs">{k}</dt><dd className="text-muted">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-4 rounded-lg bg-warning-soft p-3 text-xs text-warning">Only label questions as previous-year (PYQ) when they come from verified, appropriately authorised material.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
