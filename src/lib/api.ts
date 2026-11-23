"use client";

import { sb } from "@/lib/supabase";
import type { ExamCode, StudentResponse } from "@/lib/types";

/** Call a database function; turns Postgres errors into readable messages. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new Error(cleanError(error.message));
  return data as T;
}

export function cleanError(msg: string): string {
  if (/not signed in|JWT|jwt/i.test(msg)) return "Your session expired. Please log in again.";
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return "Network problem — check your connection and try again.";
  return msg.replace(/^closed:\s*/, "");
}

export interface KeyInfo {
  k: string[];
  n: number | null;
  tol: number;
}

export interface GradeResult extends KeyInfo {
  c: boolean | null;
  p: boolean;
  m: number;
}

export interface Overview {
  stats: [string, string, number, number, number, number][]; // chapter, difficulty, attempted, correct, unattempted, time
  trend: [string, number, number, number, number][]; // chapter, first_n, first_correct, recent_bits, recent_n
  daily: [string, number, number][]; // day, attempted, correct
  recent: { q: string; ch: string; c: boolean; s: string; at: string }[];
  repeated: Record<string, number>;
  mistakes: Record<string, number>;
  mistakes_fixed: number;
  mock_count: number;
  mocks: [string, string, string, string, number, number, number, number, string][]; // id, title, exam, kind, score, max, correct, incorrect, submitted_at
  open_mocks: [string, string, string][]; // id, title, deadline
}

export const api = {
  overview: () => rpc<Overview>("get_overview"),
  createPracticeSession: (a: {
    exam: ExamCode; count: number; subject?: string | null; chapter?: string | null; topic?: string | null;
    difficulty?: string | null; qtype?: string | null; pool?: string; mode?: string; title?: string | null; chapters?: string[] | null;
  }) =>
    rpc<string>("create_practice_session", {
      p_exam: a.exam, p_count: a.count, p_subject: a.subject || null, p_chapter: a.chapter || null, p_topic: a.topic || null,
      p_difficulty: a.difficulty || null, p_qtype: a.qtype || null, p_pool: a.pool ?? "all", p_mode: a.mode ?? "practice",
      p_title: a.title ?? null, p_chapters: a.chapters?.length ? a.chapters : null,
    }),
  createSessionFromIds: (ids: string[], mode = "practice", title = "Selected from question bank") =>
    rpc<string>("create_session_from_ids", { p_ids: ids, p_mode: mode, p_title: title }),
  createRevision: (a: { source: string; count: number; mode?: string; exam?: ExamCode; chapters?: string[]; chapter?: string | null }) =>
    rpc<string>("create_revision_session", {
      p_source: a.source, p_count: a.count, p_mode: a.mode ?? "practice", p_exam: a.exam ?? null,
      p_chapters: a.chapters?.length ? a.chapters : null, p_chapter: a.chapter ?? null,
    }),
  submitAnswer: (questionId: string, sessionId: string | null, response: StudentResponse, time: number) =>
    rpc<GradeResult>("submit_answer", { p_question: questionId, p_session: sessionId, p_response: response, p_time: Math.round(time) }),
  submitTestSession: (sessionId: string, answers: { q: string; r: StudentResponse; t: number }[]) =>
    rpc<{ score: number; max: number }>("submit_test_session", { p_session: sessionId, p_answers: answers }),
  sessionKeys: (sessionId: string) => rpc<Record<string, KeyInfo>>("get_session_keys", { p_session: sessionId }),
  solution: (questionId: string) => rpc<KeyInfo & { sol: string }>("get_solution", { p_question: questionId }),
  questionStatus: (ids: string[]) => rpc<Record<string, { a: boolean; c: boolean; b: boolean }>>("question_status", { p_questions: ids }),
  startMock: (mockId: string) => rpc<string>("start_mock", { p_mock: mockId }),
  saveMock: (attemptId: string, items: { q: string; r: StudentResponse; s: string; t: number }[]) =>
    rpc<number>("save_mock", { p_attempt: attemptId, p_items: items }),
  submitMock: (attemptId: string, auto = false) => rpc<boolean>("submit_mock", { p_attempt: attemptId, p_auto: auto }),
  closeExpiredMocks: () => rpc<number>("close_expired_mocks"),
  mockKeys: (attemptId: string) => rpc<Record<string, KeyInfo>>("get_mock_keys", { p_attempt: attemptId }),
  dailyChallenge: (exam: ExamCode) => rpc<string>("get_daily_challenge", { p_exam: exam }),
  createCustomMock: (a: { exam: ExamCode; kind: string; subject?: string | null; chapter?: string | null; difficulty?: string; count?: number; duration?: number }) =>
    rpc<string>("create_custom_mock", {
      p_exam: a.exam, p_kind: a.kind, p_subject: a.subject || null, p_chapter: a.chapter || null,
      p_difficulty: a.difficulty ?? null, p_count: a.count ?? 30, p_duration: a.duration ?? 60,
    }),
};

export function formatKey(qtype: string, k: KeyInfo | null | undefined): string {
  if (!k) return "—";
  if (qtype === "numerical") return k.tol ? `${k.n} (± ${k.tol})` : `${k.n}`;
  return (k.k ?? []).join(", ");
}
