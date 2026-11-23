"use client";

import { api } from "@/lib/api";
import { names } from "@/lib/content";
import type { StatRow, TrendRow } from "@/lib/analytics";

export interface MockSummary {
  id: string; title: string; exam: string; kind: string; score: number; max: number; correct: number; incorrect: number; submitted_at: string;
}

export interface Derived {
  stats: StatRow[];
  trends: TrendRow[];
  daily: { day: string; attempted: number; correct: number }[];
  recent: { question_id: string; chapter_id: string; chapter: string; is_correct: boolean; created_at: string; source: string }[];
  repeated: Map<string, number>;
  mistakes: Record<string, number>;
  mistakesFixed: number;
  mockCount: number;
  mocks: MockSummary[];
  openMocks: { id: string; title: string; deadline: string }[];
}

let cache: { at: number; data: Derived } | null = null;
const TTL = 120_000;

/** Call after anything that changes the student's numbers. */
export function invalidateOverview() {
  cache = null;
}

/** One small RPC powers the dashboard, analytics and Mistake Book sidebar. */
export async function getOverview(force = false): Promise<Derived> {
  if (!force && cache && Date.now() - cache.at < TTL) return cache.data;
  const [o, n] = await Promise.all([api.overview(), names()]);
  const nm = (id: string) => n.chapter.get(id);
  const data: Derived = {
    stats: o.stats.map(([chapter_id, difficulty, attempted, correct, unattempted, time_sum]) => ({
      chapter_id, difficulty, attempted, correct, unattempted, time_sum,
      chapter: nm(chapter_id)?.name ?? "Unknown chapter", subject: nm(chapter_id)?.subject ?? "—",
    })),
    trends: o.trend.map(([chapter_id, first_n, first_correct, recent_bits, recent_n]) => ({ chapter_id, first_n, first_correct, recent_bits, recent_n })),
    daily: o.daily.map(([day, attempted, correct]) => ({ day, attempted, correct })),
    recent: (o.recent ?? []).map((r) => ({ question_id: r.q, chapter_id: r.ch, chapter: nm(r.ch)?.name ?? "—", is_correct: r.c, created_at: r.at, source: r.s })),
    repeated: new Map(Object.entries(o.repeated ?? {})),
    mistakes: o.mistakes ?? {},
    mistakesFixed: o.mistakes_fixed ?? 0,
    mockCount: o.mock_count ?? 0,
    mocks: (o.mocks ?? []).map(([id, title, exam, kind, score, max, correct, incorrect, submitted_at]) => ({
      id, title, exam, kind, score: Number(score), max: Number(max), correct, incorrect, submitted_at,
    })),
    openMocks: (o.open_mocks ?? []).map(([id, title, deadline]) => ({ id, title, deadline })),
  };
  cache = { at: Date.now(), data };
  return data;
}
