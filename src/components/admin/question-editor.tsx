"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { saveQuestion, uploadImage, type QuestionPayload } from "@/lib/admin";
import { Html } from "@/components/html";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormSuccess, Input, Select, Textarea } from "@/components/ui/form";
import { renderMath } from "@/lib/render-math";
import { cn } from "@/lib/utils";

interface Syl {
  id: string;
  name: string;
  family: "jee" | "neet";
  chapters: { id: string; name: string; topics: { id: string; name: string }[] }[];
}

const LABELS = ["A", "B", "C", "D", "E", "F"];
const EXAMS = [
  { code: "jee_main", label: "JEE Main", family: "jee" },
  { code: "jee_advanced", label: "JEE Advanced", family: "jee" },
  { code: "neet", label: "NEET", family: "neet" },
] as const;

export function QuestionEditor({ syllabus, initial }: { syllabus: Syl[]; initial?: QuestionPayload & { id?: string; code?: string } }) {
  const router = useRouter();
  const [q, setQ] = useState<QuestionPayload>(
    initial ?? {
      subjectId: "",
      chapterId: "",
      topicId: null,
      exams: [],
      difficulty: "medium" as string,
      qtype: "single",
      statement: "",
      imageUrl: null,
      options: LABELS.slice(0, 4).map((label) => ({ label, body: "" })),
      correct: [],
      numericValue: null,
      tolerance: 0,
      marks: 4,
      negativeMarks: 1,
      source: "",
      year: null,
      tags: [],
      status: "draft" as const,
      solution: "",
    }
  );
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);

  const subject = syllabus.find((s) => s.id === q.subjectId);
  const chapter = subject?.chapters.find((c) => c.id === q.chapterId);
  const set = (patch: Partial<QuestionPayload>) => setQ((prev) => ({ ...prev, ...patch }));
  const previewStatement = useMemo(() => renderMath(q.statement), [q.statement]);
  const previewSolution = useMemo(() => renderMath(q.solution), [q.solution]);

  function toggleCorrect(label: string) {
    if (q.qtype === "single") set({ correct: [label] });
    else set({ correct: q.correct.includes(label) ? q.correct.filter((c) => c !== label) : [...q.correct, label].sort() });
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      set({ imageUrl: await uploadImage(file) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function save() {
    setError(null);
    setMessage(null);
    setPending(true);
    saveQuestion({ ...q, id: initial?.id, topicId: q.topicId || null, source: q.source || null })
      .then((id) => {
        setMessage("Saved. Published questions reach students on the next “Publish to students”.");
        if (!initial?.id) router.replace(`/admin/question/?id=${id}`);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not save"))
      .finally(() => setPending(false));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Subject" htmlFor="subject">
            <Select id="subject" value={q.subjectId} onChange={(e) => {
              const s = syllabus.find((x) => x.id === e.target.value);
              set({ subjectId: e.target.value, chapterId: "", topicId: null, exams: s ? q.exams.filter((x) => EXAMS.find((ex) => ex.code === x)?.family === s.family) : q.exams });
            }}>
              <option value="">Choose…</option>
              {(["jee", "neet"] as const).map((f) => (
                <optgroup key={f} label={f.toUpperCase()}>
                  {syllabus.filter((s) => s.family === f).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Chapter" htmlFor="chapter">
            <Select id="chapter" value={q.chapterId} disabled={!subject} onChange={(e) => set({ chapterId: e.target.value, topicId: null })}>
              <option value="">Choose…</option>
              {subject?.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Topic" htmlFor="topic">
            <Select id="topic" value={q.topicId ?? ""} disabled={!chapter} onChange={(e) => set({ topicId: e.target.value || null })}>
              <option value="">None</option>
              {chapter?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Applicable exams</legend>
          <div className="flex flex-wrap gap-2">
            {EXAMS.filter((e) => !subject || e.family === subject.family).map((e) => (
              <label key={e.code} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm", q.exams.includes(e.code) ? "border-primary bg-primary-soft" : "border-line")}>
                <input type="checkbox" className="accent-[var(--primary)]" checked={q.exams.includes(e.code)} onChange={() => set({ exams: q.exams.includes(e.code) ? q.exams.filter((x) => x !== e.code) : [...q.exams, e.code] })} />
                {e.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Type" htmlFor="qtype">
            <Select id="qtype" value={q.qtype} onChange={(e) => {
              const t = e.target.value as QuestionPayload["qtype"];
              set({ qtype: t, correct: t === "single" ? q.correct.slice(0, 1) : q.correct, negativeMarks: t === "multiple" ? 2 : t === "numerical" ? q.negativeMarks : q.negativeMarks });
            }}>
              <option value="single">Single correct</option>
              <option value="multiple">Multiple correct</option>
              <option value="numerical">Numerical</option>
            </Select>
          </Field>
          <Field label="Difficulty" htmlFor="difficulty">
            <Select id="difficulty" value={q.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
              <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </Select>
          </Field>
          <Field label="Marks" htmlFor="marks"><Input id="marks" type="number" step="0.5" min={0} value={q.marks} onChange={(e) => set({ marks: Number(e.target.value) })} /></Field>
          <Field label="Negative marks" htmlFor="neg"><Input id="neg" type="number" step="0.5" min={0} value={q.negativeMarks} onChange={(e) => set({ negativeMarks: Number(e.target.value) })} /></Field>
        </div>

        <Field label="Question statement" htmlFor="statement" hint="Use $...$ for inline maths and $$...$$ for display maths, e.g. $\frac{1}{2}mv^2$. **bold** is supported.">
          <Textarea id="statement" rows={6} value={q.statement} onChange={(e) => set({ statement: e.target.value })} className="font-mono text-[13px]" />
        </Field>

        <div>
          <p className="mb-1.5 text-[13px] font-medium">Figure (optional)</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-surface-2">
              <ImagePlus className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload image"}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            {q.imageUrl ? <Button variant="ghost" size="sm" onClick={() => set({ imageUrl: null })}>Remove image</Button> : null}
            <span className="text-xs text-subtle">PNG/JPEG/WebP under 1 MB</span>
          </div>
        </div>

        {q.qtype === "numerical" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Correct numeric answer" htmlFor="num"><Input id="num" type="number" step="any" value={q.numericValue ?? ""} onChange={(e) => set({ numericValue: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
            <Field label="Tolerance (±)" htmlFor="tol" hint="0 for exact answers"><Input id="tol" type="number" step="any" min={0} value={q.tolerance ?? 0} onChange={(e) => set({ tolerance: Number(e.target.value) })} /></Field>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-[13px] font-medium">Options <span className="font-normal text-muted">— tick the correct {q.qtype === "single" ? "one" : "ones"}</span></p>
            {q.options.map((o, i) => (
              <div key={o.label} className="flex items-start gap-2">
                <button type="button" onClick={() => toggleCorrect(o.label)} aria-pressed={q.correct.includes(o.label)} aria-label={`Mark ${o.label} correct`} className={cn("mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-semibold", q.correct.includes(o.label) ? "border-success bg-success text-onfill" : "border-line text-muted")}>{o.label}</button>
                <Textarea rows={1} className="min-h-10 font-mono text-[13px]" value={o.body} onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} />
                {q.options.length > 2 ? (
                  <button type="button" aria-label="Remove option" onClick={() => {
                    const opts = q.options.filter((_, j) => j !== i).map((x, j) => ({ ...x, label: LABELS[j] }));
                    set({ options: opts, correct: [] });
                  }} className="mt-1 flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                ) : null}
              </div>
            ))}
            {q.options.length < LABELS.length ? (
              <Button variant="ghost" size="sm" onClick={() => set({ options: [...q.options, { label: LABELS[q.options.length], body: "" }] })}><Plus className="h-4 w-4" /> Add option</Button>
            ) : null}
          </div>
        )}

        <Field label="Detailed solution" htmlFor="solution">
          <Textarea id="solution" rows={6} value={q.solution} onChange={(e) => set({ solution: e.target.value })} className="font-mono text-[13px]" />
        </Field>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Source" htmlFor="source" hint="Mark PYQs only from verified sources"><Input id="source" value={q.source ?? ""} onChange={(e) => set({ source: e.target.value })} /></Field>
          <Field label="Year" htmlFor="year"><Input id="year" type="number" value={q.year ?? ""} onChange={(e) => set({ year: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label="Tags" htmlFor="tags" hint="Comma separated"><Input id="tags" value={q.tags.join(", ")} onChange={(e) => set({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} /></Field>
        </div>

        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <Field label="Status" htmlFor="status">
            <Select id="status" value={q.status} onChange={(e) => set({ status: e.target.value as QuestionPayload["status"] })} className="w-40">
              <option value="draft">Draft</option><option value="review">In review</option><option value="published">Published</option>
            </Select>
          </Field>
          <Button size="lg" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save question"}</Button>
        </div>
        <FormError message={error} />
        <FormSuccess message={message} />
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-subtle">Student preview {initial?.code ? `· ${initial.code}` : ""}</p>
          {q.statement ? <Html html={previewStatement} /> : <p className="text-sm text-subtle">Start typing the statement…</p>}
          {q.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.imageUrl} alt="" className="mt-3 max-h-60 rounded-lg border border-line bg-white" />
          ) : null}
          {q.qtype !== "numerical" ? (
            <ul className="mt-4 space-y-2">
              {q.options.map((o) => (
                <li key={o.label} className={cn("flex gap-2 rounded-lg border px-3 py-2 text-sm", q.correct.includes(o.label) ? "border-success/50 bg-success-soft" : "border-line")}>
                  <span className="font-mono text-xs font-semibold">{o.label}</span>
                  <Html html={renderMath(o.body)} className="flex-1" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">Answer: <span className="font-mono">{q.numericValue ?? "—"}{q.tolerance ? ` ± ${q.tolerance}` : ""}</span></p>
          )}
          {q.solution ? (
            <div className="mt-4 rounded-xl bg-surface-2 p-3">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-subtle">Solution</p>
              <Html html={previewSolution} className="text-sm" />
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
