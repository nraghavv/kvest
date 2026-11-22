import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AnswerKey, ClientQuestion } from "@/lib/types";

const CLIENT_COLUMNS =
  "id, code, qtype, difficulty, statement, image_url, marks, negative_marks, source, year, is_sample, subjects(name), chapters(name), topics(name), question_options(label, body, sort_order)";

type Row = {
  id: string;
  code: string;
  qtype: ClientQuestion["qtype"];
  difficulty: ClientQuestion["difficulty"];
  statement: string;
  image_url: string | null;
  marks: number;
  negative_marks: number;
  source: string | null;
  year: number | null;
  is_sample: boolean;
  subjects: { name: string } | null;
  chapters: { name: string } | null;
  topics: { name: string } | null;
  question_options: { label: string; body: string; sort_order: number }[];
};

export function toClientQuestion(r: Row): ClientQuestion {
  return {
    id: r.id,
    code: r.code,
    qtype: r.qtype,
    difficulty: r.difficulty,
    statement: r.statement,
    image_url: r.image_url,
    marks: Number(r.marks),
    negative_marks: Number(r.negative_marks),
    source: r.source,
    year: r.year,
    is_sample: r.is_sample,
    subject: r.subjects?.name ?? "",
    chapter: r.chapters?.name ?? "",
    topic: r.topics?.name ?? null,
    options: [...(r.question_options ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
      .map((o) => ({ label: o.label, body: o.body })),
  };
}

/**
 * Load questions (without answer keys) in the given order.
 * Pass the user-scoped client so RLS decides visibility, or the admin client for
 * questions inside an assigned mock.
 */
export async function loadClientQuestions(supabase: SupabaseClient, ids: string[]): Promise<ClientQuestion[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("questions").select(CLIENT_COLUMNS).in("id", ids);
  if (error) throw new Error(error.message);
  const byId = new Map((data as unknown as Row[]).map((r) => [r.id, toClientQuestion(r)]));
  return ids.map((id) => byId.get(id)).filter((q): q is ClientQuestion => Boolean(q));
}

export async function loadAnswerKeys(ids: string[]): Promise<Map<string, AnswerKey>> {
  if (!ids.length) return new Map();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("question_answers")
    .select("question_id, correct_options, numeric_value, numeric_tolerance")
    .in("question_id", ids);
  if (error) throw new Error(error.message);
  return new Map(
    (data ?? []).map((a) => [
      a.question_id as string,
      {
        correct_options: (a.correct_options as string[]) ?? [],
        numeric_value: a.numeric_value === null ? null : Number(a.numeric_value),
        numeric_tolerance: Number(a.numeric_tolerance ?? 0),
      },
    ])
  );
}

export async function loadSolutions(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const admin = createAdminClient();
  const { data } = await admin.from("question_solutions").select("question_id, body").in("question_id", ids);
  return new Map((data ?? []).map((s) => [s.question_id as string, s.body as string]));
}

/** Question ids that are part of the student's in-progress mock (their solutions stay hidden). */
export async function lockedQuestionIds(userId: string): Promise<Set<string>> {
  const admin = createAdminClient();
  const { data: open } = await admin
    .from("mock_attempts")
    .select("id, mock_test_id, deadline_at")
    .eq("user_id", userId)
    .eq("status", "in_progress");
  const active = (open ?? []).filter((a) => new Date(a.deadline_at as string).getTime() > Date.now());
  if (!active.length) return new Set();
  const { data } = await admin
    .from("mock_test_questions")
    .select("question_id")
    .in("mock_test_id", active.map((a) => a.mock_test_id as string));
  return new Set((data ?? []).map((r) => r.question_id as string));
}

import { renderMath } from "@/lib/render-math";
import type { RenderedQuestion } from "@/lib/types";

export function renderQuestion(q: ClientQuestion): RenderedQuestion {
  const { options, ...rest } = q;
  return {
    ...rest,
    statementHtml: renderMath(q.statement),
    options: options.map((o) => ({ label: o.label, html: renderMath(o.body) })),
  };
}
