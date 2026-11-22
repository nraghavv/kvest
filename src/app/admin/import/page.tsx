import { Download } from "lucide-react";
import { importCsvAction } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "CSV import" };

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
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardContent>
            <ActionForm action={importCsvAction} submitLabel="Import questions" pendingLabel="Importing…" buttonClassName="mt-4">
              <div className="space-y-4">
                <Field label="CSV file" htmlFor="file" hint="UTF-8, header row required, up to 1000 rows / 2 MB.">
                  <input id="file" name="file" type="file" accept=".csv,text/csv" required className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-fg" />
                </Field>
                <Field label="Default status (when the row has none)" htmlFor="status">
                  <Select id="status" name="status" defaultValue="draft"><option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option></Select>
                </Field>
              </div>
            </ActionForm>
            <a href="/admin/import/template" className="mt-6 inline-flex items-center gap-2 text-sm text-primary hover:underline dark:text-accent"><Download className="h-4 w-4" /> Download template CSV</a>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="mb-3 font-semibold">Columns</p>
            <dl className="space-y-2 text-sm">
              {COLUMNS.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3">
                  <dt className="font-mono text-xs">{k}</dt>
                  <dd className="text-muted">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 rounded-lg bg-warning-soft p-3 text-xs text-warning">Only label questions as previous-year (PYQ) when they come from verified, appropriately authorised material.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
