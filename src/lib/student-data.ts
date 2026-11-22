import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttemptRow } from "@/lib/analytics";

type Raw = {
  question_id: string;
  is_correct: boolean | null;
  time_spent_sec: number;
  created_at: string;
  source: string;
  questions: { difficulty: string; chapter_id: string; subjects: { name: string } | null; chapters: { name: string } | null } | null;
};

/** The student's attempt history, newest first (RLS limits it to their own rows). */
export async function loadAttemptRows(supabase: SupabaseClient, userId: string, limit = 4000): Promise<AttemptRow[]> {
  const { data, error } = await supabase
    .from("practice_attempts")
    .select("question_id, is_correct, time_spent_sec, created_at, source, questions(difficulty, chapter_id, subjects(name), chapters(name))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Raw[])
    .filter((r) => r.questions)
    .map((r) => ({
      question_id: r.question_id,
      is_correct: r.is_correct,
      time_spent_sec: r.time_spent_sec,
      created_at: r.created_at,
      source: r.source,
      difficulty: r.questions!.difficulty,
      chapter_id: r.questions!.chapter_id,
      subject: r.questions!.subjects?.name ?? "—",
      chapter: r.questions!.chapters?.name ?? "—",
    }));
}

export async function loadDailyActivity(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("daily_activity")
    .select("day, attempted, correct, time_spent_sec")
    .eq("user_id", userId)
    .order("day", { ascending: false })
    .limit(400);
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
