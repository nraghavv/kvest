"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { loadAnswerKeys, loadSolutions, lockedQuestionIds } from "@/lib/questions";
import { evaluate, formatAnswer, normaliseResponse, questionRule } from "@/lib/scoring";
import { shuffle } from "@/lib/utils";
import { renderMath } from "@/lib/render-math";
import type { QType } from "@/lib/types";

export type PracticeState = { error?: string } | undefined;

const uuid = z.string().uuid();
const optUuid = z
  .string()
  .optional()
  .transform((v) => (v && v !== "all" ? v : undefined))
  .pipe(uuid.optional());

const configSchema = z.object({
  exam: z.enum(["jee_main", "jee_advanced", "neet"]),
  subjectId: optUuid,
  chapterId: optUuid,
  topicId: optUuid,
  difficulty: z.enum(["all", "easy", "medium", "hard"]).default("all"),
  qtype: z.enum(["all", "single", "multiple", "numerical"]).default("all"),
  pool: z.enum(["all", "unattempted", "attempted", "incorrect", "bookmarked"]).default("all"),
  count: z.coerce.number().int().min(1).max(50).default(10),
  mode: z.enum(["practice", "test"]).default("practice"),
  kind: z.enum(["custom", "revision"]).default("custom"),
});

function str(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" && v !== "" ? v : undefined;
}

/** Pick question ids for a practice configuration (published only, via RLS). */
async function pickQuestions(userId: string, cfg: z.infer<typeof configSchema>, chapterIds?: string[]) {
  const supabase = await createClient();
  let q = supabase.from("questions").select("id").eq("status", "published").contains("exams", [cfg.exam]).limit(1500);
  if (cfg.subjectId) q = q.eq("subject_id", cfg.subjectId);
  if (cfg.chapterId) q = q.eq("chapter_id", cfg.chapterId);
  if (cfg.topicId) q = q.eq("topic_id", cfg.topicId);
  if (chapterIds?.length) q = q.in("chapter_id", chapterIds);
  if (cfg.difficulty !== "all") q = q.eq("difficulty", cfg.difficulty);
  if (cfg.qtype !== "all") q = q.eq("qtype", cfg.qtype);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  let ids = (data ?? []).map((r) => r.id as string);

  if (cfg.pool !== "all" && ids.length) {
    if (cfg.pool === "attempted" || cfg.pool === "unattempted") {
      const { data: att } = await supabase.from("practice_attempts").select("question_id").eq("user_id", userId).not("is_correct", "is", null).limit(10000);
      const seen = new Set((att ?? []).map((r) => r.question_id as string));
      ids = ids.filter((id) => (cfg.pool === "attempted" ? seen.has(id) : !seen.has(id)));
    } else if (cfg.pool === "incorrect") {
      const { data: m } = await supabase.from("mistake_book").select("question_id").eq("user_id", userId);
      const set = new Set((m ?? []).map((r) => r.question_id as string));
      ids = ids.filter((id) => set.has(id));
    } else if (cfg.pool === "bookmarked") {
      const { data: b } = await supabase.from("bookmarks").select("question_id").eq("user_id", userId);
      const set = new Set((b ?? []).map((r) => r.question_id as string));
      ids = ids.filter((id) => set.has(id));
    }
  }
  return shuffle(ids).slice(0, cfg.count);
}

async function createSession(userId: string, mode: "practice" | "test", kind: string, title: string, config: object, ids: string[]) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("practice_sessions")
    .insert({ user_id: userId, mode, kind, title, config, question_ids: ids })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function createPracticeSessionAction(_: PracticeState, formData: FormData): Promise<PracticeState> {
  const user = await requireUser();
  const parsed = configSchema.safeParse({
    exam: str(formData, "exam"),
    subjectId: str(formData, "subjectId"),
    chapterId: str(formData, "chapterId"),
    topicId: str(formData, "topicId"),
    difficulty: str(formData, "difficulty") ?? "all",
    qtype: str(formData, "qtype") ?? "all",
    pool: str(formData, "pool") ?? "all",
    count: str(formData, "count") ?? "10",
    mode: str(formData, "mode") ?? "practice",
    kind: str(formData, "kind") ?? "custom",
  });
  if (!parsed.success) return { error: "Please check the session settings." };
  const cfg = parsed.data;
  const ids = await pickQuestions(user.id, cfg);
  if (!ids.length) {
    return { error: "No questions match these filters yet. Try widening the chapter, difficulty or pool." };
  }
  const title = str(formData, "title") ?? (cfg.mode === "test" ? "Test-mode session" : "Practice session");
  const id = await createSession(user.id, cfg.mode, cfg.kind, title.slice(0, 120), cfg, ids);
  redirect(`/practice/${id}`);
}

/** Revision session from the mistake book / bookmarks / weak chapters. */
export async function createRevisionSessionAction(_: PracticeState, formData: FormData): Promise<PracticeState> {
  const user = await requireUser();
  const source = z.enum(["mistakes", "unrevised", "bookmarks", "attempted", "weak"]).safeParse(formData.get("source"));
  const count = Math.min(50, Math.max(1, Number(formData.get("count") ?? 10) || 10));
  const mode = formData.get("mode") === "test" ? "test" : "practice";
  if (!source.success) return { error: "Choose what to revise." };
  const supabase = await createClient();
  let ids: string[] = [];
  if (source.data === "mistakes" || source.data === "unrevised") {
    let q = supabase.from("mistake_book").select("question_id").eq("user_id", user.id).order("last_wrong_at", { ascending: false }).limit(500);
    if (source.data === "unrevised") q = q.eq("revised", false);
    const chapter = formData.get("chapterId");
    const { data } = await q;
    ids = (data ?? []).map((r) => r.question_id as string);
    if (typeof chapter === "string" && uuid.safeParse(chapter).success && ids.length) {
      const { data: inCh } = await supabase.from("questions").select("id").in("id", ids).eq("chapter_id", chapter);
      const keep = new Set((inCh ?? []).map((r) => r.id as string));
      ids = ids.filter((id) => keep.has(id));
    }
  } else if (source.data === "bookmarks") {
    const { data } = await supabase.from("bookmarks").select("question_id").eq("user_id", user.id).limit(500);
    ids = (data ?? []).map((r) => r.question_id as string);
  } else if (source.data === "attempted") {
    const { data } = await supabase.from("practice_attempts").select("question_id").eq("user_id", user.id).not("is_correct", "is", null).order("created_at", { ascending: false }).limit(1000);
    ids = [...new Set((data ?? []).map((r) => r.question_id as string))];
  } else {
    const chapterIds = String(formData.get("chapterIds") ?? "").split(",").filter((c) => uuid.safeParse(c).success);
    const exam = String(formData.get("exam") ?? "");
    if (!chapterIds.length || !["jee_main", "jee_advanced", "neet"].includes(exam)) return { error: "No weak chapters detected yet." };
    ids = await pickQuestions(user.id, configSchema.parse({ exam, count }), chapterIds);
  }
  // only published questions
  if (ids.length) {
    const { data } = await supabase.from("questions").select("id").in("id", ids.slice(0, 500)).eq("status", "published");
    const ok = new Set((data ?? []).map((r) => r.id as string));
    ids = ids.filter((id) => ok.has(id));
  }
  ids = shuffle(ids).slice(0, count);
  if (!ids.length) return { error: "Nothing to revise here yet." };
  const titles: Record<string, string> = {
    mistakes: "Mistake Book revision",
    unrevised: "Unrevised mistakes",
    bookmarks: "Bookmarked questions",
    attempted: "Previously attempted questions",
    weak: "Weak chapter revision",
  };
  const id = await createSession(user.id, mode, "revision", titles[source.data], { source: source.data }, ids);
  redirect(`/practice/${id}`);
}

const answerSchema = z.object({
  questionId: uuid,
  sessionId: uuid.nullable(),
  response: z.object({ options: z.array(z.string()).max(10).optional(), numeric: z.string().max(32).optional() }),
  timeSpent: z.number().int().min(0).max(36000),
});

export interface AnswerResult {
  ok: true;
  isCorrect: boolean | null;
  partial: boolean;
  marks: number;
  correctOptions: string[];
  correctText: string;
  solutionHtml: string;
}

/** Evaluate one answer on the server (practice mode / question bank). */
export async function submitAnswerAction(input: z.infer<typeof answerSchema>): Promise<AnswerResult | { ok: false; error: string }> {
  const user = await requireUser();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid answer" };
  const { questionId, sessionId, timeSpent } = parsed.data;
  const supabase = await createClient();

  let source: "bank" | "practice" | "revision" = "bank";
  if (sessionId) {
    const { data: session } = await supabase.from("practice_sessions").select("id, mode, kind, question_ids, completed_at").eq("id", sessionId).maybeSingle();
    if (!session || !(session.question_ids as string[]).includes(questionId)) return { ok: false, error: "Question is not part of this session" };
    if (session.mode !== "practice") return { ok: false, error: "Test-mode answers are submitted together at the end" };
    source = session.kind === "revision" ? "revision" : "practice";
  }

  const { data: q } = await supabase.from("questions").select("id, qtype, marks, negative_marks").eq("id", questionId).eq("status", "published").maybeSingle();
  if (!q) return { ok: false, error: "Question not found" };
  const locked = await lockedQuestionIds(user.id);
  if (locked.has(questionId)) return { ok: false, error: "This question is part of a mock test you are taking. Finish the mock first." };

  const qtype = q.qtype as QType;
  const response = normaliseResponse(qtype, parsed.data.response);
  const keys = await loadAnswerKeys([questionId]);
  const key = keys.get(questionId);
  if (!key) return { ok: false, error: "Answer key missing for this question" };
  const result = evaluate(qtype, key, response, questionRule(q.marks, q.negative_marks, qtype));
  if (!result.attempted) return { ok: false, error: "Choose an answer first" };

  const admin = createAdminClient();
  const { count } = await admin.from("practice_attempts").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("question_id", questionId);
  const { error } = await admin.from("practice_attempts").insert({
    user_id: user.id,
    question_id: questionId,
    session_id: sessionId,
    source,
    response,
    is_correct: result.isCorrect,
    marks: result.marks,
    time_spent_sec: timeSpent,
    attempt_no: (count ?? 0) + 1,
  });
  if (error) return { ok: false, error: error.message };

  // Retrying a mistake-book question counts as revising it
  if (source === "revision") {
    await admin.from("mistake_book").update({ revised: true, revised_at: new Date().toISOString() }).eq("user_id", user.id).eq("question_id", questionId);
  }

  const solutions = await loadSolutions([questionId]);
  if (sessionId) revalidatePath(`/practice/${sessionId}`);
  return {
    ok: true,
    isCorrect: result.isCorrect,
    partial: result.partial,
    marks: result.marks,
    correctOptions: key.correct_options,
    correctText: formatAnswer(qtype, key),
    solutionHtml: renderMath(solutions.get(questionId) ?? ""),
  };
}

const testSubmitSchema = z.object({
  sessionId: uuid,
  answers: z.array(
    z.object({
      questionId: uuid,
      response: z.object({ options: z.array(z.string()).max(10).optional(), numeric: z.string().max(32).optional() }),
      timeSpent: z.number().int().min(0).max(36000),
    })
  ).max(60),
});

/** Finish a test-mode practice session: evaluate everything at once with exam-style scoring. */
export async function submitTestSessionAction(input: z.infer<typeof testSubmitSchema>): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = testSubmitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid submission" };
  const supabase = await createClient();
  const { data: session } = await supabase.from("practice_sessions").select("id, mode, kind, question_ids, completed_at").eq("id", parsed.data.sessionId).maybeSingle();
  if (!session) return { ok: false, error: "Session not found" };
  if (session.mode !== "test") return { ok: false, error: "Not a test-mode session" };

  const admin = createAdminClient();
  // Claim completion atomically to prevent duplicate submission.
  const { data: claimed } = await admin
    .from("practice_sessions")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", session.id)
    .eq("user_id", user.id)
    .is("completed_at", null)
    .select("id");
  if (!claimed?.length) return { ok: true };

  const ids = session.question_ids as string[];
  const { data: qs } = await admin.from("questions").select("id, qtype, marks, negative_marks").in("id", ids);
  const keys = await loadAnswerKeys(ids);
  const byId = new Map(parsed.data.answers.map((a) => [a.questionId, a]));
  const rows = [];
  let score = 0;
  let max = 0;
  const { data: prior } = await admin.from("practice_attempts").select("question_id").eq("user_id", user.id).in("question_id", ids);
  const priorCount = new Map<string, number>();
  for (const p of prior ?? []) priorCount.set(p.question_id as string, (priorCount.get(p.question_id as string) ?? 0) + 1);

  for (const q of qs ?? []) {
    const qtype = q.qtype as QType;
    const key = keys.get(q.id as string);
    max += Number(q.marks);
    const ans = byId.get(q.id as string);
    if (!key || !ans) continue;
    const response = normaliseResponse(qtype, ans.response);
    const r = evaluate(qtype, key, response, questionRule(q.marks, q.negative_marks, qtype));
    if (!r.attempted) continue;
    score += r.marks;
    rows.push({
      user_id: user.id,
      question_id: q.id,
      session_id: session.id,
      source: session.kind === "revision" ? "revision" : "test",
      response,
      is_correct: r.isCorrect,
      marks: r.marks,
      time_spent_sec: ans.timeSpent,
      attempt_no: (priorCount.get(q.id as string) ?? 0) + 1,
    });
  }
  if (rows.length) {
    const { error } = await admin.from("practice_attempts").insert(rows);
    if (error) return { ok: false, error: error.message };
  }
  await admin.from("practice_sessions").update({ score, max_score: max }).eq("id", session.id);
  revalidatePath(`/practice/${session.id}`);
  return { ok: true };
}

/** Reveal a solution from the question bank (blocked while the question is in an active mock). */
export async function revealSolutionAction(questionId: string): Promise<{ ok: boolean; error?: string; solutionHtml?: string; correctText?: string; correctOptions?: string[] }> {
  const user = await requireUser();
  if (!uuid.safeParse(questionId).success) return { ok: false, error: "Invalid question" };
  const supabase = await createClient();
  const { data: q } = await supabase.from("questions").select("id, qtype").eq("id", questionId).eq("status", "published").maybeSingle();
  if (!q) return { ok: false, error: "Question not found" };
  const locked = await lockedQuestionIds(user.id);
  if (locked.has(questionId)) return { ok: false, error: "Finish your ongoing mock test to see this solution." };
  const [keys, sols] = await Promise.all([loadAnswerKeys([questionId]), loadSolutions([questionId])]);
  const key = keys.get(questionId);
  return {
    ok: true,
    solutionHtml: renderMath(sols.get(questionId) ?? ""),
    correctText: key ? formatAnswer(q.qtype as QType, key) : "",
    correctOptions: key?.correct_options ?? [],
  };
}

export async function toggleBookmarkAction(questionId: string): Promise<{ bookmarked: boolean }> {
  const user = await requireUser();
  if (!uuid.safeParse(questionId).success) return { bookmarked: false };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("bookmarks").select("question_id").eq("user_id", user.id).eq("question_id", questionId).maybeSingle();
  if (existing) {
    await supabase.from("bookmarks").delete().eq("user_id", user.id).eq("question_id", questionId);
    revalidatePath("/mistakes");
    return { bookmarked: false };
  }
  await supabase.from("bookmarks").insert({ user_id: user.id, question_id: questionId });
  revalidatePath("/mistakes");
  return { bookmarked: true };
}

/** Start a practice session from questions ticked in the question bank. */
export async function createSelectedSessionAction(_: PracticeState, formData: FormData): Promise<PracticeState> {
  const user = await requireUser();
  const ids = formData.getAll("ids").filter((v): v is string => typeof v === "string" && uuid.safeParse(v).success).slice(0, 50);
  if (!ids.length) return { error: "Tick at least one question to practise." };
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("id").in("id", ids).eq("status", "published");
  const ok = new Set((data ?? []).map((r) => r.id as string));
  const keep = ids.filter((id) => ok.has(id));
  if (!keep.length) return { error: "Those questions are not available." };
  const mode = formData.get("mode") === "test" ? "test" : "practice";
  const id = await createSession(user.id, mode, "custom", "Selected from question bank", { source: "bank" }, keep);
  redirect(`/practice/${id}`);
}
