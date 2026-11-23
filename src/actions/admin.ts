"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Papa from "papaparse";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { shuffle } from "@/lib/utils";
import { invalidateQuestion, invalidateSyllabus } from "@/lib/question-cache";

// All mutations here run with the service role, but only after requireAdmin()
// has verified the caller holds a content role. They touch question content only.

export type AdminState = { error?: string; message?: string } | undefined;
const uuid = z.string().uuid();

const questionSchema = z
  .object({
    id: uuid.optional(),
    subjectId: uuid,
    chapterId: uuid,
    topicId: uuid.nullable(),
    exams: z.array(z.enum(["jee_main", "jee_advanced", "neet"])).min(1, "Pick at least one exam"),
    difficulty: z.enum(["easy", "medium", "hard"]),
    qtype: z.enum(["single", "multiple", "numerical"]),
    statement: z.string().trim().min(5, "Question statement is too short").max(20000),
    imageUrl: z.string().url().nullable().or(z.literal("").transform(() => null)),
    options: z.array(z.object({ label: z.string().regex(/^[A-H]$/), body: z.string().trim().min(1, "Options can't be empty").max(4000) })).max(8),
    correct: z.array(z.string().regex(/^[A-H]$/)),
    numericValue: z.number().nullable(),
    tolerance: z.number().min(0).default(0),
    marks: z.number().min(0).max(100),
    negativeMarks: z.number().min(0).max(100),
    source: z.string().trim().max(200).nullable(),
    year: z.number().int().min(1950).max(2100).nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20),
    status: z.enum(["draft", "review", "published"]),
    solution: z.string().max(30000),
  })
  .superRefine((q, ctx) => {
    if (q.qtype === "numerical") {
      if (q.numericValue === null || !Number.isFinite(q.numericValue)) ctx.addIssue({ code: "custom", message: "Numerical questions need a numeric answer" });
    } else {
      if (q.options.length < 2) ctx.addIssue({ code: "custom", message: "Add at least two options" });
      const labels = new Set(q.options.map((o) => o.label));
      if (!q.correct.length) ctx.addIssue({ code: "custom", message: "Mark the correct option(s)" });
      if (q.correct.some((c) => !labels.has(c))) ctx.addIssue({ code: "custom", message: "Correct answer must be one of the options" });
      if (q.qtype === "single" && q.correct.length !== 1) ctx.addIssue({ code: "custom", message: "Single-correct questions need exactly one correct option" });
    }
  });

export type QuestionPayload = z.input<typeof questionSchema>;

async function assertHierarchy(admin: ReturnType<typeof createAdminClient>, subjectId: string, chapterId: string, topicId: string | null) {
  const { data: ch } = await admin.from("chapters").select("id, subject_id").eq("id", chapterId).maybeSingle();
  if (!ch || ch.subject_id !== subjectId) return "Chapter does not belong to the chosen subject";
  if (topicId) {
    const { data: t } = await admin.from("topics").select("chapter_id").eq("id", topicId).maybeSingle();
    if (!t || t.chapter_id !== chapterId) return "Topic does not belong to the chosen chapter";
  }
  return null;
}

export async function saveQuestionAction(payload: QuestionPayload): Promise<{ ok: boolean; error?: string; id?: string }> {
  const user = await requireAdmin();
  const parsed = questionSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const q = parsed.data;
  const admin = createAdminClient();
  const hierarchyError = await assertHierarchy(admin, q.subjectId, q.chapterId, q.topicId);
  if (hierarchyError) return { ok: false, error: hierarchyError };

  const row = {
    subject_id: q.subjectId,
    chapter_id: q.chapterId,
    topic_id: q.topicId,
    exams: q.exams,
    difficulty: q.difficulty,
    qtype: q.qtype,
    statement: q.statement,
    image_url: q.imageUrl,
    marks: q.marks,
    negative_marks: q.negativeMarks,
    source: q.source || null,
    year: q.year,
    tags: q.tags,
    status: q.status,
  };
  let id = q.id;
  if (id) {
    const { error } = await admin.from("questions").update(row).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data, error } = await admin.from("questions").insert({ ...row, created_by: user.id }).select("id").single();
    if (error) return { ok: false, error: error.message };
    id = data.id as string;
  }
  // options
  await admin.from("question_options").delete().eq("question_id", id);
  if (q.qtype !== "numerical" && q.options.length) {
    const { error } = await admin.from("question_options").insert(q.options.map((o, i) => ({ question_id: id, label: o.label, body: o.body, sort_order: i + 1 })));
    if (error) return { ok: false, error: error.message };
  }
  const { error: aErr } = await admin.from("question_answers").upsert({
    question_id: id,
    correct_options: q.qtype === "numerical" ? [] : [...new Set(q.correct)].sort(),
    numeric_value: q.qtype === "numerical" ? q.numericValue : null,
    numeric_tolerance: q.qtype === "numerical" ? q.tolerance : 0,
  });
  if (aErr) return { ok: false, error: aErr.message };
  await admin.from("question_solutions").upsert({ question_id: id, body: q.solution, updated_at: new Date().toISOString() });
  invalidateQuestion(id);
  revalidatePath("/admin/questions");
  return { ok: true, id };
}

export async function setQuestionStatusAction(id: string, status: "draft" | "review" | "published") {
  await requireAdmin();
  if (!uuid.safeParse(id).success || !["draft", "review", "published"].includes(status)) return { ok: false };
  const admin = createAdminClient();
  const { error } = await admin.from("questions").update({ status }).eq("id", id);
  invalidateQuestion(id);
  revalidatePath("/admin/questions");
  return { ok: !error, error: error?.message };
}

export async function deleteQuestionAction(id: string) {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  const admin = createAdminClient();
  const { error } = await admin.from("questions").delete().eq("id", id);
  if (error) {
    if (/foreign key|violates/i.test(error.message)) return { ok: false, error: "This question is used in a mock test. Unpublish it instead of deleting." };
    return { ok: false, error: error.message };
  }
  invalidateQuestion(id);
  revalidatePath("/admin/questions");
  return { ok: true };
}

export async function uploadQuestionImageAction(formData: FormData): Promise<{ ok: boolean; url?: string; error?: string }> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose an image" };
  if (file.size > 1024 * 1024) return { ok: false, error: "Images must be under 1 MB" };
  const types: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
  const ext = types[file.type];
  if (!ext) return { ok: false, error: "Use PNG, JPEG, WebP or GIF" };
  const admin = createAdminClient();
  const path = `q/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await admin.storage.from("question-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: error.message };
  const { data } = admin.storage.from("question-images").getPublicUrl(path);
  return { ok: true, url: data.publicUrl };
}

// ----------------------------------------------------------------------------
// Syllabus management
// ----------------------------------------------------------------------------
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function addSyllabusItemAction(_: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  const level = formData.get("level");
  const name = String(formData.get("name") ?? "").trim();
  const parent = String(formData.get("parentId") ?? "");
  if (name.length < 2 || name.length > 80) return { error: "Name must be 2–80 characters" };
  const admin = createAdminClient();
  let error;
  if (level === "subject") {
    const family = formData.get("family");
    if (family !== "jee" && family !== "neet") return { error: "Choose JEE or NEET" };
    ({ error } = await admin.from("subjects").insert({ family, name, slug: slugify(name), sort_order: 99 }));
  } else if (level === "chapter") {
    if (!uuid.safeParse(parent).success) return { error: "Choose a subject" };
    ({ error } = await admin.from("chapters").insert({ subject_id: parent, name, slug: slugify(name), sort_order: 99 }));
  } else if (level === "topic") {
    if (!uuid.safeParse(parent).success) return { error: "Choose a chapter" };
    ({ error } = await admin.from("topics").insert({ chapter_id: parent, name, slug: slugify(name), sort_order: 99 }));
  } else return { error: "Unknown level" };
  if (error) return { error: /duplicate/i.test(error.message) ? "That name already exists here" : error.message };
  invalidateSyllabus();
  revalidatePath("/admin/syllabus");
  return { message: `Added “${name}”.` };
}

export async function renameSyllabusItemAction(level: "subject" | "chapter" | "topic", id: string, name: string) {
  await requireAdmin();
  if (!uuid.safeParse(id).success || name.trim().length < 2) return { ok: false, error: "Invalid name" };
  const table = level === "subject" ? "subjects" : level === "chapter" ? "chapters" : "topics";
  const admin = createAdminClient();
  const { error } = await admin.from(table).update({ name: name.trim().slice(0, 80) }).eq("id", id);
  invalidateSyllabus();
  invalidateQuestion();
  revalidatePath("/admin/syllabus");
  return { ok: !error, error: error?.message };
}

export async function deleteSyllabusItemAction(level: "subject" | "chapter" | "topic", id: string) {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  const table = level === "subject" ? "subjects" : level === "chapter" ? "chapters" : "topics";
  const admin = createAdminClient();
  const { error } = await admin.from(table).delete().eq("id", id);
  invalidateSyllabus();
  revalidatePath("/admin/syllabus");
  if (error) return { ok: false, error: /foreign|violates/i.test(error.message) ? "Questions still use this item. Move or delete them first." : error.message };
  return { ok: true };
}

// ----------------------------------------------------------------------------
// CSV import
// ----------------------------------------------------------------------------
export async function importCsvAction(_: AdminState, formData: FormData): Promise<AdminState> {
  const user = await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV file" };
  if (file.size > 2 * 1024 * 1024) return { error: "CSV must be under 2 MB" };
  const defaultStatus = formData.get("status") === "published" ? "published" : formData.get("status") === "review" ? "review" : "draft";
  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
  if (parsed.errors.length && !parsed.data.length) return { error: `Could not read CSV: ${parsed.errors[0].message}` };
  if (parsed.data.length > 1000) return { error: "Import at most 1000 rows at a time" };

  const admin = createAdminClient();
  const [{ data: subjects }, { data: chapters }, { data: topics }] = await Promise.all([
    admin.from("subjects").select("id, family, slug"),
    admin.from("chapters").select("id, subject_id, slug"),
    admin.from("topics").select("id, chapter_id, name, slug"),
  ]);
  const subj = new Map((subjects ?? []).map((s) => [`${s.family}/${s.slug}`, s.id as string]));
  const chap = new Map((chapters ?? []).map((c) => [`${c.subject_id}/${c.slug}`, c.id as string]));
  const top = new Map((topics ?? []).flatMap((t) => [[`${t.chapter_id}/${(t.name as string).toLowerCase()}`, t.id as string], [`${t.chapter_id}/${t.slug}`, t.id as string]]));

  const errors: string[] = [];
  let created = 0;
  for (const [i, raw] of parsed.data.entries()) {
    const line = i + 2;
    const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v ?? "").trim()]));
    const family = (r.exam_family || "").toLowerCase();
    const subjectId = subj.get(`${family}/${(r.subject_slug || "").toLowerCase()}`);
    if (!subjectId) { errors.push(`Row ${line}: unknown subject ${family}/${r.subject_slug}`); continue; }
    const chapterId = chap.get(`${subjectId}/${(r.chapter_slug || "").toLowerCase()}`);
    if (!chapterId) { errors.push(`Row ${line}: unknown chapter ${r.chapter_slug}`); continue; }
    const topicId = r.topic ? top.get(`${chapterId}/${r.topic.toLowerCase()}`) ?? null : null;
    if (r.topic && !topicId) { errors.push(`Row ${line}: unknown topic “${r.topic}” (create it first)`); continue; }
    const options = ["a", "b", "c", "d", "e", "f"]
      .map((l) => ({ label: l.toUpperCase(), body: r[`option_${l}`] ?? "" }))
      .filter((o) => o.body);
    const split = (v: string) => (v ? v.split(/[;|]/).map((s) => s.trim()).filter(Boolean) : []);
    const num = (v: string) => (v === "" || v === undefined ? null : Number(v));
    const payload: QuestionPayload = {
      subjectId,
      chapterId,
      topicId,
      exams: split(r.exams).map((e) => e.toLowerCase()) as ("jee_main" | "jee_advanced" | "neet")[],
      difficulty: (r.difficulty || "medium").toLowerCase() as "easy",
      qtype: (r.qtype || "single").toLowerCase() as "single",
      statement: r.statement,
      imageUrl: r.image_url || null,
      options,
      correct: split((r.correct || "").toUpperCase()),
      numericValue: num(r.numeric_answer),
      tolerance: Number(r.tolerance || 0),
      marks: Number(r.marks || 4),
      negativeMarks: Number(r.negative_marks || (r.qtype === "numerical" ? 0 : 1)),
      source: r.source || null,
      year: r.year ? Number(r.year) : null,
      tags: split(r.tags),
      status: (["draft", "review", "published"].includes(r.status) ? r.status : defaultStatus) as "draft",
      solution: r.solution || "",
    };
    const check = questionSchema.safeParse(payload);
    if (!check.success) { errors.push(`Row ${line}: ${check.error.issues[0].message}`); continue; }
    const res = await saveQuestionAction(payload);
    if (!res.ok) errors.push(`Row ${line}: ${res.error}`);
    else created++;
  }
  void user;
  revalidatePath("/admin/questions");
  const head = `Imported ${created} of ${parsed.data.length} rows.`;
  if (errors.length) return { error: `${head}\n${errors.slice(0, 15).join("\n")}${errors.length > 15 ? `\n…and ${errors.length - 15} more` : ""}` };
  return { message: head };
}

// ----------------------------------------------------------------------------
// Official mocks & templates
// ----------------------------------------------------------------------------
export async function createOfficialMockAction(_: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  const s = z
    .object({
      title: z.string().trim().min(3).max(120),
      templateId: uuid,
      kind: z.enum(["full", "subject", "chapter", "custom"]),
      subjectId: z.string().optional().transform((v) => (v ? v : undefined)).pipe(uuid.optional()),
      chapterId: z.string().optional().transform((v) => (v ? v : undefined)).pipe(uuid.optional()),
      count: z.coerce.number().int().min(1).max(300).default(30),
      duration: z.coerce.number().int().min(5).max(600).optional(),
      description: z.string().trim().max(500).optional(),
    })
    .safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string" && v !== "")));
  if (!s.success) return { error: s.error.issues[0].message };
  const cfg = s.data;
  const admin = createAdminClient();
  const { data: tpl } = await admin.from("exam_templates").select("*").eq("id", cfg.templateId).maybeSingle();
  if (!tpl) return { error: "Template not found" };
  let q = admin.from("questions").select("id, qtype, subjects(slug, name, sort_order)").eq("status", "published").contains("exams", [tpl.exam]).limit(5000);
  if (cfg.kind !== "full" && cfg.subjectId) q = q.eq("subject_id", cfg.subjectId);
  if (cfg.kind !== "full" && cfg.chapterId) q = q.eq("chapter_id", cfg.chapterId);
  const { data: pool } = await q;
  type P = { id: string; qtype: string; subjects: { slug: string; name: string; sort_order: number } | null };
  const rows = shuffle((pool ?? []) as unknown as P[]);
  let picked: P[] = [];
  if (cfg.kind === "full") {
    for (const sec of (tpl.sections as { subject: string; single: number; multiple: number; numerical: number }[]) ?? []) {
      for (const t of ["single", "multiple", "numerical"] as const) {
        picked.push(...rows.filter((r) => r.subjects?.slug === sec.subject && r.qtype === t).slice(0, Number(sec[t] ?? 0)));
      }
    }
  } else picked = rows.slice(0, cfg.count);
  if (!picked.length) return { error: "No published questions match." };
  picked.sort((a, b) => (a.subjects?.sort_order ?? 0) - (b.subjects?.sort_order ?? 0));
  const { data: mock, error } = await admin
    .from("mock_tests")
    .insert({
      title: cfg.title,
      exam: tpl.exam,
      kind: cfg.kind,
      template_id: tpl.id,
      duration_minutes: cfg.duration ?? tpl.duration_minutes,
      marking: tpl.marking,
      description: cfg.description ?? null,
      is_published: false,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  await admin.from("mock_test_questions").insert(picked.map((p, i) => ({ mock_test_id: mock.id, question_id: p.id, position: i + 1, section: p.subjects?.name ?? "" })));
  revalidatePath("/admin/mocks");
  return { message: `Created “${cfg.title}” with ${picked.length} questions (unpublished).` };
}

export async function setMockPublishedAction(id: string, published: boolean) {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false };
  const admin = createAdminClient();
  const { error } = await admin.from("mock_tests").update({ is_published: published }).eq("id", id).is("owner_id", null);
  revalidatePath("/admin/mocks");
  return { ok: !error };
}

export async function updateTemplateAction(_: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid template" };
  const duration = Number(formData.get("duration"));
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) return { error: "Duration must be 1–600 minutes" };
  let sections: unknown, marking: unknown;
  try {
    sections = JSON.parse(String(formData.get("sections")));
    marking = JSON.parse(String(formData.get("marking")));
  } catch {
    return { error: "Sections and marking must be valid JSON" };
  }
  const rule = z.object({ correct: z.number(), wrong: z.number(), partial: z.number().optional() });
  const ok =
    z.array(z.object({ subject: z.string(), single: z.number().int().min(0), multiple: z.number().int().min(0), numerical: z.number().int().min(0) })).safeParse(sections).success &&
    z.object({ single: rule, multiple: rule, numerical: rule }).safeParse(marking).success;
  if (!ok) return { error: "Sections or marking JSON doesn't match the expected shape" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("exam_templates")
    .update({ duration_minutes: duration, sections, marking, instructions: String(formData.get("instructions") ?? "").slice(0, 2000) || null })
    .eq("id", id.data);
  if (error) return { error: error.message };
  revalidatePath("/admin/mocks");
  return { message: "Template saved. New mocks will use it; existing mocks keep their marking." };
}

export async function goToNewQuestion() {
  await requireAdmin();
  redirect("/admin/questions/new");
}
