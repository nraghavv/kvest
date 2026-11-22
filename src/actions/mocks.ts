"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { finalizeMockAttempt, getOrCreateDailyChallenge, GRACE_SECONDS } from "@/lib/mock-engine";
import { normaliseResponse } from "@/lib/scoring";
import { shuffle } from "@/lib/utils";
import type { QType } from "@/lib/types";

export type MockState = { error?: string } | undefined;
const uuid = z.string().uuid();

/** Begin (or resume) an attempt on a mock the student can see. */
export async function startMockAction(_: MockState, formData: FormData): Promise<MockState> {
  const user = await requireUser();
  const mockId = uuid.safeParse(formData.get("mockTestId"));
  if (!mockId.success) return { error: "Invalid mock test" };
  const supabase = await createClient();
  // RLS: only published official mocks or the student's own custom mocks are visible.
  const { data: mock } = await supabase.from("mock_tests").select("id, duration_minutes").eq("id", mockId.data).maybeSingle();
  if (!mock) return { error: "Mock test not found" };

  const admin = createAdminClient();
  const { data: open } = await admin.from("mock_attempts").select("id, deadline_at").eq("user_id", user.id).eq("mock_test_id", mock.id).eq("status", "in_progress").maybeSingle();
  if (open) {
    if (new Date(open.deadline_at as string).getTime() + GRACE_SECONDS * 1000 > Date.now()) redirect(`/mocks/attempt/${open.id}`);
    await finalizeMockAttempt(open.id as string, user.id, { auto: true });
  }

  const { data: qs } = await admin.from("mock_test_questions").select("question_id").eq("mock_test_id", mock.id);
  if (!qs?.length) return { error: "This mock has no questions yet." };

  const deadline = new Date(Date.now() + Number(mock.duration_minutes) * 60_000);
  const { data: attempt, error } = await admin
    .from("mock_attempts")
    .insert({ user_id: user.id, mock_test_id: mock.id, deadline_at: deadline.toISOString() })
    .select("id")
    .single();
  if (error) {
    // Unique index hit by a parallel request: resume that attempt.
    const { data: again } = await admin.from("mock_attempts").select("id").eq("user_id", user.id).eq("mock_test_id", mock.id).eq("status", "in_progress").maybeSingle();
    if (again) redirect(`/mocks/attempt/${again.id}`);
    return { error: error.message };
  }
  await admin.from("mock_responses").insert(qs.map((q) => ({ attempt_id: attempt.id, question_id: q.question_id, state: "not_visited" })));
  redirect(`/mocks/attempt/${attempt.id}`);
}

export async function startDailyChallengeAction(_: MockState, formData: FormData): Promise<MockState> {
  await requireUser();
  const exam = z.enum(["jee_main", "jee_advanced", "neet"]).safeParse(formData.get("exam"));
  if (!exam.success) return { error: "Invalid exam" };
  const id = await getOrCreateDailyChallenge(exam.data);
  if (!id) return { error: "There aren't enough published questions for a daily challenge yet." };
  redirect(`/mocks/${id}`);
}

const saveSchema = z.object({
  attemptId: uuid,
  items: z
    .array(
      z.object({
        questionId: uuid,
        response: z.object({ options: z.array(z.string()).max(10).optional(), numeric: z.string().max(32).optional() }),
        state: z.enum(["not_answered", "answered", "marked", "answered_marked"]),
        timeSpent: z.number().int().min(0).max(36000),
      })
    )
    .min(1)
    .max(200),
});

export type SaveResult = { ok: true; serverNow: number } | { ok: false; error: string; closed?: boolean };

/** Autosave responses. Rejected once the attempt is submitted or the server clock says time is up. */
export async function saveMockResponsesAction(input: z.infer<typeof saveSchema>): Promise<SaveResult> {
  const user = await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid data" };
  const admin = createAdminClient();
  const { data: attempt } = await admin.from("mock_attempts").select("id, status, started_at, deadline_at, mock_test_id").eq("id", parsed.data.attemptId).eq("user_id", user.id).maybeSingle();
  if (!attempt) return { ok: false, error: "Attempt not found" };
  if (attempt.status !== "in_progress") return { ok: false, error: "This test has already been submitted.", closed: true };
  if (Date.now() > new Date(attempt.deadline_at as string).getTime() + GRACE_SECONDS * 1000) {
    return { ok: false, error: "Time is up.", closed: true };
  }

  const ids = parsed.data.items.map((i) => i.questionId);
  const { data: allowed } = await admin.from("mock_test_questions").select("question_id, questions(qtype)").eq("mock_test_id", attempt.mock_test_id).in("question_id", ids);
  const qtypeOf = new Map(((allowed ?? []) as unknown as { question_id: string; questions: { qtype: QType } | null }[]).map((r) => [r.question_id, r.questions?.qtype ?? "single"]));
  const elapsed = Math.ceil((Date.now() - new Date(attempt.started_at as string).getTime()) / 1000);

  const rows = parsed.data.items
    .filter((i) => qtypeOf.has(i.questionId))
    .map((i) => {
      const qtype = qtypeOf.get(i.questionId)! as QType;
      const response = normaliseResponse(qtype, i.response);
      const hasAnswer = Boolean(response.options?.length || response.numeric);
      let state = i.state;
      if (!hasAnswer && state === "answered") state = "not_answered";
      if (!hasAnswer && state === "answered_marked") state = "marked";
      if (hasAnswer && state === "not_answered") state = "answered";
      return {
        attempt_id: attempt.id,
        question_id: i.questionId,
        response,
        state,
        time_spent_sec: Math.min(i.timeSpent, elapsed + 5),
        updated_at: new Date().toISOString(),
      };
    });
  if (rows.length) {
    const { error } = await admin.from("mock_responses").upsert(rows, { onConflict: "attempt_id,question_id" });
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true, serverNow: Date.now() };
}

export async function submitMockAction(input: { attemptId: string; auto?: boolean }): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const id = uuid.safeParse(input.attemptId);
  if (!id.success) return { ok: false, error: "Invalid attempt" };
  const res = await finalizeMockAttempt(id.data, user.id, { auto: input.auto });
  if (!res.ok) return { ok: false, error: res.error };
  revalidatePath("/mocks");
  revalidatePath("/dashboard");
  return { ok: true };
}

const customSchema = z.object({
  exam: z.enum(["jee_main", "jee_advanced", "neet"]),
  kind: z.enum(["full", "subject", "chapter", "custom"]),
  subjectId: z.string().optional().transform((v) => (v ? v : undefined)).pipe(uuid.optional()),
  chapterId: z.string().optional().transform((v) => (v ? v : undefined)).pipe(uuid.optional()),
  difficulty: z.enum(["all", "easy", "medium", "hard"]).default("all"),
  count: z.coerce.number().int().min(5).max(200).default(30),
  duration: z.coerce.number().int().min(5).max(240).default(60),
});

/** Build a personal mock from the question bank (full-length uses the exam template's section pattern). */
export async function createCustomMockAction(_: MockState, formData: FormData): Promise<MockState> {
  const user = await requireUser();
  const g = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" && v !== "" ? v : undefined;
  };
  const parsed = customSchema.safeParse({
    exam: g("exam"),
    kind: g("kind") ?? "custom",
    subjectId: g("subjectId"),
    chapterId: g("chapterId"),
    difficulty: g("difficulty") ?? "all",
    count: g("count") ?? "30",
    duration: g("duration") ?? "60",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the mock settings" };
  const cfg = parsed.data;
  if (cfg.kind === "subject" && !cfg.subjectId) return { error: "Choose a subject for a subject-wise mock." };
  if (cfg.kind === "chapter" && !cfg.chapterId) return { error: "Choose a chapter for a chapter-wise mock." };

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: tpl } = await admin.from("exam_templates").select("id, name, duration_minutes, sections, marking").eq("exam", cfg.exam).eq("is_active", true).order("created_at").limit(1).maybeSingle();
  if (!tpl) return { error: "No exam template is configured for this exam." };

  let q = supabase.from("questions").select("id, qtype, subject_id, subjects(slug, name, sort_order)").eq("status", "published").contains("exams", [cfg.exam]).limit(3000);
  if (cfg.kind !== "full") {
    if (cfg.subjectId) q = q.eq("subject_id", cfg.subjectId);
    if (cfg.chapterId) q = q.eq("chapter_id", cfg.chapterId);
    if (cfg.difficulty !== "all") q = q.eq("difficulty", cfg.difficulty);
  }
  const { data: pool } = await q;
  type P = { id: string; qtype: QType; subjects: { slug: string; name: string; sort_order: number } | null };
  const rows = shuffle((pool ?? []) as unknown as P[]);
  if (!rows.length) return { error: "No published questions match these settings yet." };

  let picked: P[] = [];
  let duration = cfg.duration;
  let title = "";
  if (cfg.kind === "full") {
    const sections = (tpl.sections as { subject: string; single: number; multiple: number; numerical: number }[]) ?? [];
    for (const s of sections) {
      for (const t of ["single", "multiple", "numerical"] as const) {
        const want = Number(s[t] ?? 0);
        if (!want) continue;
        picked.push(...rows.filter((r) => r.subjects?.slug === s.subject && r.qtype === t).slice(0, want));
      }
    }
    duration = Number(tpl.duration_minutes);
    title = `${tpl.name} (personal)`;
  } else {
    picked = rows.slice(0, cfg.count);
    title = cfg.kind === "subject" ? `Subject-wise mock · ${picked[0]?.subjects?.name ?? ""}` : cfg.kind === "chapter" ? "Chapter-wise mock" : "Custom mock";
  }
  if (!picked.length) return { error: "Not enough questions in the bank for this pattern yet." };
  picked.sort((a, b) => (a.subjects?.sort_order ?? 0) - (b.subjects?.sort_order ?? 0) || ["single", "multiple", "numerical"].indexOf(a.qtype) - ["single", "multiple", "numerical"].indexOf(b.qtype));

  const { data: mock, error } = await admin
    .from("mock_tests")
    .insert({
      title,
      exam: cfg.exam,
      kind: cfg.kind,
      template_id: tpl.id,
      duration_minutes: duration,
      marking: tpl.marking,
      description: cfg.kind === "full" && picked.length < 20 ? `Built from the ${picked.length} questions currently available for this pattern.` : null,
      owner_id: user.id,
      is_published: false,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const { error: qErr } = await admin.from("mock_test_questions").insert(picked.map((p, i) => ({ mock_test_id: mock.id, question_id: p.id, position: i + 1, section: p.subjects?.name ?? "" })));
  if (qErr) return { error: qErr.message };
  redirect(`/mocks/${mock.id}`);
}
