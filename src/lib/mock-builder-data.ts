"use client";

import { rpc } from "@/lib/api";
import { plainSnippet, type BQ, type MockPick } from "@/lib/mock-builder";
import { sb } from "@/lib/supabase";
import type { ExamCode, Family } from "@/lib/types";

export interface DbTemplate {
  id: string; exam: ExamCode; slug: string; name: string; duration_minutes: number;
  sections: { subject: string; single?: number; multiple?: number; numerical?: number }[];
  marking: Record<string, { correct: number; wrong: number; partial?: number }>;
  instructions: string | null;
}

export interface OfficialMock {
  id: string; title: string; exam: ExamCode; kind: string; template_id: string | null; duration_minutes: number;
  description: string | null; is_published: boolean; question_count: number; created_at: string;
}

/** PostgREST returns at most 1000 rows per request; page through everything. */
export async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** Ids of questions in the static bundle students load right now (bypasses the browser cache). */
export async function liveIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  await Promise.all((["jee", "neet"] as Family[]).map(async (f) => {
    try {
      const r = await fetch(`/content/index-${f}.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      for (const row of (await r.json()) as [string][]) ids.add(row[0]);
    } catch { /* offline: treat as not live */ }
  }));
  return ids;
}

type QRow = {
  id: string; code: string; subject_id: string; chapter_id: string; topic_id: string | null; difficulty: BQ["difficulty"];
  qtype: BQ["qtype"]; exams: ExamCode[]; year: number | null; tags: string[] | null; source: string | null; is_sample: boolean;
  status: BQ["status"]; statement: string;
};

/** Every question (any status) with usage counts across official mocks. */
export async function loadBank(exceptMock?: string | null): Promise<BQ[]> {
  const [rows, mocks, live] = await Promise.all([
    all<QRow>((a, b) => sb().from("questions")
      .select("id, code, subject_id, chapter_id, topic_id, difficulty, qtype, exams, year, tags, source, is_sample, status, statement")
      .order("code").range(a, b)),
    loadOfficialMocks(),
    liveIds(),
  ]);
  const ids = mocks.map((m) => m.id).filter((m) => m !== exceptMock);
  const usage = ids.length
    ? await all<{ question_id: string; mock_test_id: string }>((a, b) => sb().from("mock_test_questions")
      .select("question_id, mock_test_id").in("mock_test_id", ids).order("mock_test_id").range(a, b))
    : [];
  const used = new Map<string, number>();
  for (const u of usage) used.set(u.question_id, (used.get(u.question_id) ?? 0) + 1);
  return rows.map((r) => ({
    id: r.id, code: r.code, subjectId: r.subject_id, chapterId: r.chapter_id, topicId: r.topic_id, difficulty: r.difficulty,
    qtype: r.qtype, exams: r.exams ?? [], year: r.year, tags: r.tags ?? [], source: r.source, isSample: r.is_sample,
    status: r.status, snippet: plainSnippet(r.statement ?? ""), used: used.get(r.id) ?? 0, live: live.has(r.id),
  }));
}

export async function loadTemplates(): Promise<DbTemplate[]> {
  const { data, error } = await sb().from("exam_templates").select("*").eq("is_active", true).order("exam");
  if (error) throw new Error(error.message);
  return (data ?? []) as DbTemplate[];
}

export async function loadOfficialMocks(): Promise<OfficialMock[]> {
  const { data, error } = await sb().from("mock_tests")
    .select("id, title, exam, kind, template_id, duration_minutes, description, is_published, question_count, created_at")
    .is("owner_id", null).neq("kind", "daily").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as OfficialMock[];
}

export async function loadMock(id: string) {
  const [m, q] = await Promise.all([
    sb().from("mock_tests").select("id, title, exam, kind, template_id, duration_minutes, description, is_published, question_count, created_at").eq("id", id).is("owner_id", null).maybeSingle(),
    sb().from("mock_test_questions").select("question_id, section, position").eq("mock_test_id", id).order("position"),
  ]);
  if (m.error) throw new Error(m.error.message);
  if (!m.data) throw new Error("Mock not found");
  if (q.error) throw new Error(q.error.message);
  return { mock: m.data as OfficialMock, picks: (q.data ?? []).map((r) => ({ id: r.question_id as string, section: r.section as string })) };
}

/** Which mocks have been attempted (yes/no only — admins never see student results). */
export async function attemptedMocks(ids: string[]) {
  if (!ids.length) return new Set<string>();
  return new Set(await rpc<string[]>("admin_mocks_attempted", { p_ids: ids }));
}

export async function questionDetail(id: string) {
  const [q, o, a] = await Promise.all([
    sb().from("questions").select("statement, image_url, source, year").eq("id", id).single(),
    sb().from("question_options").select("label, body, sort_order").eq("question_id", id).order("sort_order"),
    sb().from("question_answers").select("correct_options, numeric_value, numeric_tolerance").eq("question_id", id).maybeSingle(),
  ]);
  if (q.error) throw new Error(q.error.message);
  return { ...q.data, options: o.data ?? [], answer: a.data };
}

export interface SaveMockInput {
  id?: string | null; title: string; exam: ExamCode; kind: string; template_id: string | null; duration: number;
  description: string; published: boolean; questions: MockPick[];
}

export const saveMock = (p: SaveMockInput) => rpc<string>("admin_save_mock", { p });
export const setMockPublished = (id: string, published: boolean) => rpc<null>("admin_set_mock_published", { p_mock: id, p_published: published });
export const deleteMock = (id: string) => rpc<null>("admin_delete_mock", { p_mock: id });
