"use client";

import { sb } from "@/lib/supabase";

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface AdminOverview {
  students: number;
  new_7d: number;
  active_today: number;
  active_7d: number;
  answers_total: number;
  answers_correct: number;
  mocks_submitted: number;
  mocks_in_progress: number;
  avg_mock_pct: number | null;
  questions_published: number;
  questions_draft: number;
  by_exam: Record<string, number>;
  daily: { day: string; active: number; answers: number; signups: number }[];
  recent_students: { id: string; name: string; username: string | null; email: string | null; exam: string | null; joined: string }[];
  mocks: { id: string; title: string; exam: string; published: boolean; questions: number; attempts: number; avg_pct: number | null; high_pct: number | null }[];
  hardest: { chapter: string; subject: string; attempted: number; accuracy: number }[];
}

export interface AdminStudentRow {
  id: string;
  display_name: string;
  username: string | null;
  email: string | null;
  target_exam: string | null;
  target_exam_date: string | null;
  joined: string;
  last_sign_in_at: string | null;
  last_active: string | null;
  is_admin: boolean;
  answered: number;
  correct: number;
  mocks: number;
  mock_avg: number | null;
}

export interface AdminStudent {
  profile: {
    id: string;
    display_name: string;
    username: string | null;
    email: string | null;
    login_email: string | null;
    target_exam: string | null;
    target_exam_date: string | null;
    prep_start_date: string | null;
    created_at: string;
    last_sign_in_at: string | null;
    is_admin: boolean;
  };
  totals: { answered: number; correct: number; time_sec: number; days_active: number };
  subjects: { subject: string; attempted: number; correct: number; unattempted: number; time_sum: number }[];
  chapters: { chapter: string; subject: string; attempted: number; correct: number; time_sum: number }[];
  daily: { day: string; attempted: number; correct: number }[];
  mocks: {
    id: string; mock_id: string; title: string; status: string; score: number | null; max: number | null;
    correct: number | null; incorrect: number | null; unattempted: number | null; time_sec: number | null;
    started_at: string; submitted_at: string | null; auto: boolean;
  }[];
  practice: { sessions: number; completed: number };
  mistakes: { total: number; revised: number; by_category: Record<string, number> };
}

export interface AdminMockResults {
  mock: { id: string; title: string; exam: string; kind: string; duration: number; questions: number; published: boolean; created_at: string };
  attempts: {
    id: string; user_id: string; name: string; username: string | null; email: string | null; status: string;
    score: number | null; max: number | null; correct: number | null; incorrect: number | null; unattempted: number | null;
    time_sec: number | null; submitted_at: string | null; auto: boolean;
  }[];
  questions: { id: string; code: string; position: number; section: string; qtype: string; attempted: number; correct: number }[];
}

export const adminApi = {
  overview: () => rpc<AdminOverview>("admin_overview"),
  students: (search: string, limit: number, offset: number, sort: string) =>
    rpc<{ total: number; rows: AdminStudentRow[] }>("admin_students", { p_search: search || null, p_limit: limit, p_offset: offset, p_sort: sort }),
  student: (id: string) => rpc<AdminStudent>("admin_student", { p_user: id }),
  mockResults: (id: string) => rpc<AdminMockResults>("admin_mock_results", { p_mock: id }),
  setAdmin: (id: string, on: boolean) => rpc<void>("admin_set_admin", { p_user: id, p_on: on }),
  deleteStudent: (id: string) => rpc<void>("admin_delete_student", { p_user: id }),
  resetPassword: (login: string, password: string) => rpc<string>("admin_reset_password", { p_username: login, p_password: password }),
};

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

export function loginOf(s: { username?: string | null; email?: string | null; login_email?: string | null }) {
  return s.username ?? s.email ?? s.login_email ?? "—";
}

export function relDay(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDuration(sec: number | null): string {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
