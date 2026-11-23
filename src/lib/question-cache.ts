import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSyllabus, type SyllabusSubject } from "@/lib/syllabus";
import { renderMath } from "@/lib/render-math";
import { renderQuestion, toClientQuestion } from "@/lib/questions";
import type { AnswerKey, Family, QType, RenderedQuestion } from "@/lib/types";

// Shared, cross-request cache for content that is identical for every student.
// Rendering LaTeX is the most CPU-hungry thing the server does; with this cache
// each question is rendered once per content change instead of once per view.

const DAY = 60 * 60 * 24;

const QUESTION_COLUMNS =
  "id, code, qtype, difficulty, statement, image_url, marks, negative_marks, source, year, is_sample, subjects(name), chapters(name), topics(name), question_options(label, body, sort_order)";

function cachedQuestion(id: string) {
  return unstable_cache(
    async (): Promise<RenderedQuestion | null> => {
      const admin = createAdminClient();
      const { data } = await admin.from("questions").select(QUESTION_COLUMNS).eq("id", id).eq("status", "published").maybeSingle();
      if (!data) return null;
      return renderQuestion(toClientQuestion(data as never));
    },
    ["kvest-q-v1", id],
    { tags: ["questions", `q-${id}`], revalidate: DAY }
  )();
}

/** Published questions, pre-rendered, in the given order. Missing/unpublished ids are skipped. */
export async function getRenderedQuestions(ids: string[]): Promise<RenderedQuestion[]> {
  const out = await Promise.all(ids.map((id) => cachedQuestion(id)));
  return out.filter((q): q is RenderedQuestion => Boolean(q));
}

export interface CachedKey {
  qtype: QType;
  marks: number;
  negative: number;
  key: AnswerKey;
  solutionHtml: string;
}

function cachedKey(id: string) {
  return unstable_cache(
    async (): Promise<CachedKey | null> => {
      const admin = createAdminClient();
      const [{ data: q }, { data: a }, { data: s }] = await Promise.all([
        admin.from("questions").select("qtype, marks, negative_marks").eq("id", id).maybeSingle(),
        admin.from("question_answers").select("correct_options, numeric_value, numeric_tolerance").eq("question_id", id).maybeSingle(),
        admin.from("question_solutions").select("body").eq("question_id", id).maybeSingle(),
      ]);
      if (!q || !a) return null;
      return {
        qtype: q.qtype as QType,
        marks: Number(q.marks),
        negative: Number(q.negative_marks),
        key: {
          correct_options: (a.correct_options as string[]) ?? [],
          numeric_value: a.numeric_value === null ? null : Number(a.numeric_value),
          numeric_tolerance: Number(a.numeric_tolerance ?? 0),
        },
        solutionHtml: renderMath((s?.body as string) ?? ""),
      };
    },
    ["kvest-key-v1", id],
    { tags: ["questions", `q-${id}`], revalidate: DAY }
  )();
}

/** Answer keys + rendered solutions (server-side only — never send keys before evaluation). */
export async function getKeys(ids: string[]): Promise<Map<string, CachedKey>> {
  const out = await Promise.all(ids.map(async (id) => [id, await cachedKey(id)] as const));
  return new Map(out.filter((e): e is readonly [string, CachedKey] => Boolean(e[1])));
}

export const getSyllabus = (family?: Family): Promise<SyllabusSubject[]> =>
  unstable_cache(async () => loadSyllabus(createAdminClient(), family), ["kvest-syllabus-v1", family ?? "all"], {
    tags: ["syllabus"],
    revalidate: DAY,
  })();

export function invalidateQuestion(id?: string) {
  revalidateTag(id ? `q-${id}` : "questions");
}

export function invalidateSyllabus() {
  revalidateTag("syllabus");
}
