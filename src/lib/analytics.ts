// Pure analytics helpers. Inputs are the student's own pre-aggregated rows
// (user_chapter_stats, daily_activity, mistake_book) plus a short window of recent
// attempts, so pages stay fast no matter how much history a student has.

/** One row of user_chapter_stats, joined with names. */
export interface StatRow {
  chapter_id: string;
  chapter: string;
  subject: string;
  difficulty: string;
  attempted: number;
  correct: number;
  unattempted: number;
  time_sum: number;
}

/** A recent answered attempt (newest window only). */
export interface RecentRow {
  question_id: string;
  chapter_id: string;
  is_correct: boolean | null;
  created_at: string;
}

export interface Bucket {
  key: string;
  label: string;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number; // 0-100
  avgTime: number; // seconds
}

export function pct(n: number, d: number): number {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : 0;
}

function group(rows: StatRow[], keyOf: (r: StatRow) => string, labelOf: (r: StatRow) => string): Bucket[] {
  const map = new Map<string, { label: string; a: number; c: number; t: number }>();
  for (const r of rows) {
    const k = keyOf(r);
    const b = map.get(k) ?? { label: labelOf(r), a: 0, c: 0, t: 0 };
    b.a += r.attempted;
    b.c += r.correct;
    b.t += r.time_sum;
    map.set(k, b);
  }
  return [...map.entries()]
    .filter(([, b]) => b.a > 0)
    .map(([key, b]) => ({
      key,
      label: b.label,
      attempted: b.a,
      correct: b.c,
      incorrect: b.a - b.c,
      accuracy: pct(b.c, b.a),
      avgTime: b.a ? Math.round(b.t / b.a) : 0,
    }));
}

export function summarise(rows: StatRow[]) {
  let attempted = 0, correct = 0, unattempted = 0, time = 0;
  for (const r of rows) {
    attempted += r.attempted;
    correct += r.correct;
    unattempted += r.unattempted;
    time += r.time_sum;
  }
  return {
    attempted,
    correct,
    incorrect: attempted - correct,
    unattempted,
    accuracy: pct(correct, attempted),
    avgTime: attempted ? Math.round(time / attempted) : 0,
  };
}

export const bySubject = (rows: StatRow[]) => group(rows, (r) => r.subject, (r) => r.subject).sort((a, b) => a.label.localeCompare(b.label));
export const byChapter = (rows: StatRow[]) => group(rows, (r) => r.chapter_id, (r) => r.chapter).sort((a, b) => b.attempted - a.attempted);
export const byDifficulty = (rows: StatRow[]) => {
  const order = ["easy", "medium", "hard"];
  return group(rows, (r) => r.difficulty, (r) => r.difficulty[0].toUpperCase() + r.difficulty.slice(1)).sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key)
  );
};

/** IST calendar day (YYYY-MM-DD) for a timestamp. */
export function istDay(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Date(date.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Consecutive days of practice ending today (or yesterday, so a streak survives until the day ends). */
export function currentStreak(days: string[], today = istDay(new Date())): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function longestStreak(days: string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

type Daily = { day: string; attempted: number; correct: number };

/** Last `n` days of activity, oldest first. */
export function activitySeries(daily: Daily[], n = 14, today = istDay(new Date())) {
  const map = new Map(daily.map((d) => [d.day, d]));
  const out: { day: string; label: string; attempted: number; correct: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const rec = map.get(day);
    out.push({
      day,
      label: new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
      attempted: rec?.attempted ?? 0,
      correct: rec?.correct ?? 0,
    });
  }
  return out;
}

/** Weekly accuracy trend from daily activity (weeks start Monday, IST). */
export function weeklyTrend(daily: Daily[], weeks = 8) {
  const weekStart = (day: string) => {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  const map = new Map<string, { a: number; c: number }>();
  for (const r of daily) {
    if (!r.attempted) continue;
    const w = weekStart(r.day);
    const b = map.get(w) ?? { a: 0, c: 0 };
    b.a += r.attempted;
    b.c += r.correct;
    map.set(w, b);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-weeks)
    .map(([w, b]) => ({
      week: w,
      label: new Date(w + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
      attempted: b.a,
      accuracy: pct(b.c, b.a),
    }));
}

export interface Weakness {
  chapterId: string;
  chapter: string;
  subject: string;
  attempted: number;
  accuracy: number;
  avgTime: number;
  repeatedWrong: number;
  reasons: string[];
  severity: number;
  suggestion: string;
}

/**
 * Deterministic weakness detection.
 * A chapter is weak when it has enough attempts and shows low accuracy, repeated
 * wrong answers on the same question, unusually slow solving, or recent misses.
 */
export function detectWeaknesses(
  stats: StatRow[],
  repeatedByChapter: Map<string, number> = new Map(),
  recent: RecentRow[] = [],
  minAttempts = 3
): Weakness[] {
  const overall = summarise(stats);
  if (!overall.attempted) return [];
  const chapters = new Map<string, { chapter: string; subject: string; a: number; c: number; t: number }>();
  for (const r of stats) {
    const g = chapters.get(r.chapter_id) ?? { chapter: r.chapter, subject: r.subject, a: 0, c: 0, t: 0 };
    g.a += r.attempted;
    g.c += r.correct;
    g.t += r.time_sum;
    chapters.set(r.chapter_id, g);
  }
  const recentByChapter = new Map<string, RecentRow[]>();
  for (const r of recent) {
    if (r.is_correct === null) continue;
    const list = recentByChapter.get(r.chapter_id) ?? [];
    list.push(r);
    recentByChapter.set(r.chapter_id, list);
  }

  const out: Weakness[] = [];
  for (const [chapterId, g] of chapters) {
    if (g.a < minAttempts) continue;
    const accuracy = pct(g.c, g.a);
    const avgTime = Math.round(g.t / g.a);
    const repeatedWrong = repeatedByChapter.get(chapterId) ?? 0;
    const last5 = (recentByChapter.get(chapterId) ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
    const recentWrong = last5.filter((r) => !r.is_correct).length;

    const reasons: string[] = [];
    let severity = 0;
    if (accuracy < 60) {
      reasons.push(`Accuracy ${accuracy}%`);
      severity += (60 - accuracy) / 10;
    }
    if (repeatedWrong > 0) {
      reasons.push(`${repeatedWrong} question${repeatedWrong > 1 ? "s" : ""} answered wrong more than once`);
      severity += repeatedWrong * 1.5;
    }
    if (overall.avgTime > 0 && avgTime > overall.avgTime * 1.5 && avgTime > 60) {
      reasons.push(`Slow: ${avgTime}s per question vs ${overall.avgTime}s overall`);
      severity += 1;
    }
    if (recentWrong >= 3) {
      reasons.push(`${recentWrong} of your last ${last5.length} attempts were wrong`);
      severity += 1;
    }
    if (!reasons.length) continue;
    out.push({
      chapterId,
      chapter: g.chapter,
      subject: g.subject,
      attempted: g.a,
      accuracy,
      avgTime,
      repeatedWrong,
      reasons,
      severity: Math.round(severity * 10) / 10,
      suggestion: suggestionFor(g.chapter, accuracy, avgTime, overall.avgTime, repeatedWrong),
    });
  }
  return out.sort((a, b) => b.severity - a.severity);
}

export function suggestionFor(chapter: string, accuracy: number, avgTime: number, overallAvg: number, repeated: number): string {
  if (accuracy < 40) {
    return `Your accuracy in ${chapter} is ${accuracy}%. Revise the fundamentals and attempt 15 easy-level questions before moving to harder problems.`;
  }
  if (repeated > 0) {
    return `You have repeated mistakes in ${chapter}. Re-attempt those questions from your Mistake Book and classify why each went wrong.`;
  }
  if (accuracy < 60) {
    return `Your accuracy in ${chapter} is ${accuracy}%. Practise 10 medium-level questions in practice mode and read every solution, including the ones you get right.`;
  }
  if (overallAvg > 0 && avgTime > overallAvg * 1.5) {
    return `You are accurate but slow in ${chapter} (${avgTime}s per question). Take a timed test-mode session of 10 questions to build speed.`;
  }
  return `Keep ${chapter} warm with a short mixed session this week.`;
}

/**
 * Improvement on comparable work: a chapter's first 5 answers (stored once in
 * user_chapter_first) vs its 5 most recent answers. Needs 10+ answers in the chapter.
 */
export function chapterImprovement(
  stats: StatRow[],
  firsts: { chapter_id: string; n: number; correct: number }[],
  recent: RecentRow[],
  window = 5
) {
  const totals = new Map<string, { chapter: string; subject: string; a: number }>();
  for (const r of stats) {
    const t = totals.get(r.chapter_id) ?? { chapter: r.chapter, subject: r.subject, a: 0 };
    t.a += r.attempted;
    totals.set(r.chapter_id, t);
  }
  const out: { chapter: string; subject: string; first: number; latest: number; change: number; attempts: number }[] = [];
  for (const f of firsts) {
    const t = totals.get(f.chapter_id);
    if (!t || t.a < window * 2 || f.n < window) continue;
    const latest = recent
      .filter((r) => r.chapter_id === f.chapter_id && r.is_correct !== null)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, window);
    if (latest.length < window) continue;
    const first = pct(f.correct, f.n);
    const last = pct(latest.filter((r) => r.is_correct).length, latest.length);
    out.push({ chapter: t.chapter, subject: t.subject, first, latest: last, change: Math.round((last - first) * 10) / 10, attempts: t.a });
  }
  return out.sort((a, b) => b.change - a.change);
}

export function formatDuration(sec: number): string {
  if (!sec || sec < 0) return "0s";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}
