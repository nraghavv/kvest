import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAnswerKeys } from "@/lib/questions";
import { evaluate, normaliseResponse, ruleFor } from "@/lib/scoring";
import { istDay } from "@/lib/analytics";
import { seededShuffle } from "@/lib/utils";
import type { ExamCode, MarkingScheme, QType, StudentResponse } from "@/lib/types";

export const GRACE_SECONDS = 20;

export interface SectionSummary {
  key: string;
  label: string;
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  max: number;
}

/**
 * Evaluate and close a mock attempt. Safe to call more than once: only the first call
 * that flips the status from in_progress to submitted records results.
 */
export async function finalizeMockAttempt(attemptId: string, userId: string, opts: { auto?: boolean } = {}) {
  const admin = createAdminClient();
  const { data: attempt } = await admin
    .from("mock_attempts")
    .select("id, user_id, status, started_at, deadline_at, mock_test_id, mock_tests(marking)")
    .eq("id", attemptId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!attempt) return { ok: false as const, error: "Attempt not found" };
  if (attempt.status === "submitted") return { ok: true as const, already: true };

  const marking = (attempt.mock_tests as unknown as { marking: MarkingScheme } | null)?.marking as MarkingScheme;
  const { data: mtq } = await admin
    .from("mock_test_questions")
    .select("question_id, position, questions(id, qtype, chapter_id, subjects(name), chapters(name))")
    .eq("mock_test_id", attempt.mock_test_id)
    .order("position");
  type Q = { id: string; qtype: QType; chapter_id: string; subjects: { name: string } | null; chapters: { name: string } | null };
  const items = ((mtq ?? []) as unknown as { question_id: string; questions: Q | null }[]).filter((r) => r.questions);
  const ids = items.map((i) => i.question_id);

  const [{ data: responses }, keys] = await Promise.all([
    admin.from("mock_responses").select("question_id, response, time_spent_sec, state").eq("attempt_id", attemptId),
    loadAnswerKeys(ids),
  ]);
  const respById = new Map((responses ?? []).map((r) => [r.question_id as string, r]));

  const now = new Date();
  const deadline = new Date(attempt.deadline_at as string);
  const submittedAt = now < deadline ? now : deadline;
  const elapsed = Math.max(0, Math.round((submittedAt.getTime() - new Date(attempt.started_at as string).getTime()) / 1000));

  const subj = new Map<string, SectionSummary>();
  const chap = new Map<string, SectionSummary>();
  const bump = (m: Map<string, SectionSummary>, key: string, label: string, f: (s: SectionSummary) => void) => {
    const s = m.get(key) ?? { key, label, total: 0, correct: 0, incorrect: 0, unattempted: 0, score: 0, max: 0 };
    f(s);
    m.set(key, s);
  };

  let score = 0;
  let max = 0;
  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  const responseUpdates: { attempt_id: string; question_id: string; response: StudentResponse; state: string; time_spent_sec: number; is_correct: boolean | null; marks: number; updated_at: string }[] = [];
  const attemptRows: Record<string, unknown>[] = [];

  for (const item of items) {
    const q = item.questions!;
    const rule = ruleFor(marking, q.qtype);
    const key = keys.get(q.id);
    const saved = respById.get(q.id);
    const response = normaliseResponse(q.qtype, saved?.response);
    const ev = key ? evaluate(q.qtype, key, response, rule) : { attempted: false, isCorrect: null, partial: false, marks: 0 };
    max += rule.correct;
    score += ev.marks;
    if (!ev.attempted) unattempted++;
    else if (ev.isCorrect) correct++;
    else incorrect++;
    const subject = q.subjects?.name ?? "—";
    const chapter = q.chapters?.name ?? "—";
    for (const [m, k, l] of [[subj, subject, subject], [chap, q.chapter_id, `${chapter}`]] as const) {
      bump(m, k, l, (s) => {
        s.total++;
        s.max += rule.correct;
        s.score += ev.marks;
        if (!ev.attempted) s.unattempted++;
        else if (ev.isCorrect) s.correct++;
        else s.incorrect++;
      });
    }
    const time = Math.max(0, Math.min(Number(saved?.time_spent_sec ?? 0), elapsed));
    responseUpdates.push({
      attempt_id: attemptId,
      question_id: q.id,
      response,
      state: (saved?.state as string) ?? "not_visited",
      time_spent_sec: time,
      is_correct: ev.isCorrect,
      marks: ev.marks,
      updated_at: now.toISOString(),
    });
    attemptRows.push({
      user_id: userId,
      question_id: q.id,
      mock_attempt_id: attemptId,
      source: "mock",
      response,
      is_correct: ev.isCorrect,
      marks: ev.marks,
      time_spent_sec: time,
      created_at: submittedAt.toISOString(),
    });
  }

  const round = (n: number) => Math.round(n * 100) / 100;
  const summary = {
    subjects: [...subj.values()].map((s) => ({ ...s, score: round(s.score) })),
    chapters: [...chap.values()].map((s) => ({ ...s, score: round(s.score) })),
  };

  // Atomic claim: only one submission wins.
  const { data: claimed } = await admin
    .from("mock_attempts")
    .update({
      status: "submitted",
      submitted_at: submittedAt.toISOString(),
      auto_submitted: Boolean(opts.auto) || now >= deadline,
      score: round(score),
      max_score: round(max),
      correct,
      incorrect,
      unattempted,
      time_spent_sec: elapsed,
      summary,
    })
    .eq("id", attemptId)
    .eq("status", "in_progress")
    .select("id");
  if (!claimed?.length) return { ok: true as const, already: true };

  if (responseUpdates.length) await admin.from("mock_responses").upsert(responseUpdates, { onConflict: "attempt_id,question_id" });
  if (attemptRows.length) await admin.from("practice_attempts").insert(attemptRows);
  return { ok: true as const, already: false };
}

/** Close any of the user's attempts whose time has run out (lazy auto-submission). */
export async function finalizeExpiredAttempts(userId: string) {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - GRACE_SECONDS * 1000).toISOString();
  const { data } = await admin.from("mock_attempts").select("id").eq("user_id", userId).eq("status", "in_progress").lt("deadline_at", cutoff);
  for (const a of data ?? []) await finalizeMockAttempt(a.id as string, userId, { auto: true });
}

/** Today's daily challenge for an exam — created on first request, same for everyone. */
export async function getOrCreateDailyChallenge(exam: ExamCode) {
  const admin = createAdminClient();
  const day = istDay(new Date());
  const { data: existing } = await admin.from("mock_tests").select("id").eq("kind", "daily").eq("exam", exam).eq("daily_date", day).maybeSingle();
  if (existing) return existing.id as string;

  const { data: tpl } = await admin.from("exam_templates").select("id, marking").eq("exam", exam).eq("is_active", true).limit(1).maybeSingle();
  const { data: pool } = await admin.from("questions").select("id, subjects(name, sort_order)").eq("status", "published").contains("exams", [exam]).limit(2000);
  type P = { id: string; subjects: { name: string; sort_order: number } | null };
  const picked = seededShuffle((pool ?? []) as unknown as P[], `${exam}-${day}`)
    .slice(0, 10)
    .sort((a, b) => (a.subjects?.sort_order ?? 0) - (b.subjects?.sort_order ?? 0));
  const ids = picked.map((p) => p.id);
  if (!ids.length) return null;
  const { data: created, error } = await admin
    .from("mock_tests")
    .insert({
      title: `Daily challenge · ${new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`,
      exam,
      kind: "daily",
      template_id: tpl?.id ?? null,
      duration_minutes: 20,
      marking: tpl?.marking ?? { single: { correct: 4, wrong: -1 }, multiple: { correct: 4, wrong: -2, partial: 1 }, numerical: { correct: 4, wrong: -1 } },
      description: "Ten questions, twenty minutes. A new set every day.",
      is_published: true,
      daily_date: day,
    })
    .select("id")
    .single();
  if (error) {
    // Another request created it first (unique index) — fetch it.
    const { data: again } = await admin.from("mock_tests").select("id").eq("kind", "daily").eq("exam", exam).eq("daily_date", day).maybeSingle();
    return (again?.id as string) ?? null;
  }
  await admin.from("mock_test_questions").insert(picked.map((p, i) => ({ mock_test_id: created.id, question_id: p.id, position: i + 1, section: p.subjects?.name ?? "" })));
  return created.id as string;
}
