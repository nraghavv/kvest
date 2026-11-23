import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecentRow, StatRow } from "@/lib/analytics";

// All loaders read through the user's RLS-scoped client and return small payloads:
// aggregates, not raw history.

export async function loadStats(supabase: SupabaseClient, userId: string): Promise<StatRow[]> {
  const { data, error } = await supabase
    .from("user_chapter_stats")
    .select("chapter_id, difficulty, attempted, correct, unattempted, time_sum, chapters(name, subjects(name))")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  type R = { chapter_id: string; difficulty: string; attempted: number; correct: number; unattempted: number; time_sum: number; chapters: { name: string; subjects: { name: string } | null } | null };
  return ((data ?? []) as unknown as R[]).map((r) => ({
    chapter_id: r.chapter_id,
    chapter: r.chapters?.name ?? "—",
    subject: r.chapters?.subjects?.name ?? "—",
    difficulty: r.difficulty,
    attempted: r.attempted,
    correct: r.correct,
    unattempted: r.unattempted,
    time_sum: r.time_sum,
  }));
}

export async function loadFirsts(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("user_chapter_first").select("chapter_id, n, correct").eq("user_id", userId);
  return (data ?? []) as { chapter_id: string; n: number; correct: number }[];
}

export type RecentWithName = RecentRow & { chapter: string; source: string };

/** Most recent answered attempts (bounded window). */
export async function loadRecent(supabase: SupabaseClient, userId: string, limit = 200): Promise<RecentWithName[]> {
  const { data } = await supabase
    .from("practice_attempts")
    .select("question_id, is_correct, created_at, source, questions(chapter_id, chapters(name))")
    .eq("user_id", userId)
    .not("is_correct", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  type R = { question_id: string; is_correct: boolean | null; created_at: string; source: string; questions: { chapter_id: string; chapters: { name: string } | null } | null };
  return ((data ?? []) as unknown as R[])
    .filter((r) => r.questions)
    .map((r) => ({
      question_id: r.question_id,
      is_correct: r.is_correct,
      created_at: r.created_at,
      source: r.source,
      chapter_id: r.questions!.chapter_id,
      chapter: r.questions!.chapters?.name ?? "—",
    }));
}

/** Count of questions answered wrong 2+ times, per chapter. */
export async function loadRepeatedMistakes(supabase: SupabaseClient, userId: string): Promise<Map<string, number>> {
  const { data } = await supabase.from("mistake_book").select("questions(chapter_id)").eq("user_id", userId).gte("wrong_count", 2).limit(2000);
  const map = new Map<string, number>();
  for (const r of (data ?? []) as unknown as { questions: { chapter_id: string } | null }[]) {
    if (!r.questions) continue;
    map.set(r.questions.chapter_id, (map.get(r.questions.chapter_id) ?? 0) + 1);
  }
  return map;
}

export async function loadDailyActivity(supabase: SupabaseClient, userId: string, days = 120) {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("daily_activity")
    .select("day, attempted, correct, time_spent_sec")
    .eq("user_id", userId)
    .gte("day", since)
    .order("day", { ascending: false });
  return (data ?? []) as { day: string; attempted: number; correct: number; time_spent_sec: number }[];
}

export async function loadSubmittedMocks(supabase: SupabaseClient, userId: string, limit = 50) {
  const { data } = await supabase
    .from("mock_attempts")
    .select("id, score, max_score, correct, incorrect, unattempted, submitted_at, started_at, time_spent_sec, mock_tests(title, exam, kind)")
    .eq("user_id", userId)
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as {
    id: string;
    score: number | null;
    max_score: number | null;
    correct: number | null;
    incorrect: number | null;
    unattempted: number | null;
    submitted_at: string;
    started_at: string;
    time_spent_sec: number | null;
    mock_tests: { title: string; exam: string; kind: string } | null;
  }[];
}
