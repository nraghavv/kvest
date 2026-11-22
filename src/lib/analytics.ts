// Pure analytics helpers. Every number is derived from the student's real attempt rows.

export interface AttemptRow {
  question_id: string;
  is_correct: boolean | null;
  time_spent_sec: number;
  created_at: string;
  difficulty: string;
  subject: string;
  chapter_id: string;
  chapter: string;
  source: string;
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

function bucketise(rows: AttemptRow[], keyOf: (r: AttemptRow) => string, labelOf: (r: AttemptRow) => string): Bucket[] {
  const map = new Map<string, { label: string; attempted: number; correct: number; time: number }>();
  for (const r of rows) {
    if (r.is_correct === null) continue;
    const k = keyOf(r);
    const b = map.get(k) ?? { label: labelOf(r), attempted: 0, correct: 0, time: 0 };
    b.attempted += 1;
    if (r.is_correct) b.correct += 1;
    b.time += r.time_spent_sec;
    map.set(k, b);
  }
  return [...map.entries()].map(([key, b]) => ({
    key,
    label: b.label,
    attempted: b.attempted,
    correct: b.correct,
    incorrect: b.attempted - b.correct,
    accuracy: pct(b.correct, b.attempted),
    avgTime: b.attempted ? Math.round(b.time / b.attempted) : 0,
  }));
}

export function summarise(rows: AttemptRow[]) {
  const answered = rows.filter((r) => r.is_correct !== null);
  const correct = answered.filter((r) => r.is_correct).length;
  const unattempted = rows.length - answered.length;
  const time = answered.reduce((s, r) => s + r.time_spent_sec, 0);
  return {
    attempted: answered.length,
    correct,
    incorrect: answered.length - correct,
    unattempted,
    accuracy: pct(correct, answered.length),
    avgTime: answered.length ? Math.round(time / answered.length) : 0,
    uniqueQuestions: new Set(answered.map((r) => r.question_id)).size,
  };
}

export const bySubject = (rows: AttemptRow[]) =>
  bucketise(rows, (r) => r.subject, (r) => r.subject).sort((a, b) => a.label.localeCompare(b.label));
export const byChapter = (rows: AttemptRow[]) =>
  bucketise(rows, (r) => r.chapter_id, (r) => `${r.chapter}`).sort((a, b) => b.attempted - a.attempted);
export const byDifficulty = (rows: AttemptRow[]) => {
  const order = ["easy", "medium", "hard"];
  return bucketise(rows, (r) => r.difficulty, (r) => r.difficulty[0].toUpperCase() + r.difficulty.slice(1)).sort(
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

/** Last `n` days of activity, oldest first. */
export function activitySeries(
  daily: { day: string; attempted: number; correct: number }[],
  n = 14,
  today = istDay(new Date())
) {
  const map = new Map(daily.map((d) => [d.day, d]));
  const out: { day: string; label: string; attempted: number; correct: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const rec = map.get(day);
    const dt = new Date(day + "T00:00:00Z");
    out.push({
      day,
      label: dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
      attempted: rec?.attempted ?? 0,
      correct: rec?.correct ?? 0,
    });
  }
  return out;
}

/** Weekly accuracy trend (ISO-ish weeks starting Monday, IST). */
export function weeklyTrend(rows: AttemptRow[], weeks = 8) {
  const answered = rows.filter((r) => r.is_correct !== null);
  const weekStart = (day: string) => {
    const d = new Date(day + "T00:00:00Z");
    const dow = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - dow);
    return d.toISOString().slice(0, 10);
  };
  const map = new Map<string, { a: number; c: number }>();
  for (const r of answered) {
    const w = weekStart(istDay(r.created_at));
    const b = map.get(w) ?? { a: 0, c: 0 };
    b.a += 1;
    if (r.is_correct) b.c += 1;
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
 * A chapter is weak when it has enough attempts and shows low accuracy,
 * repeated wrong answers on the same question, or unusually slow solving.
 */
export function detectWeaknesses(rows: AttemptRow[], minAttempts = 3): Weakness[] {
  const answered = rows.filter((r) => r.is_correct !== null);
  if (!answered.length) return [];
  const overallAvgTime = answered.reduce((s, r) => s + r.time_spent_sec, 0) / answered.length;

  const groups = new Map<string, AttemptRow[]>();
  for (const r of answered) {
    const g = groups.get(r.chapter_id) ?? [];
    g.push(r);
    groups.set(r.chapter_id, g);
  }

  const out: Weakness[] = [];
  for (const [chapterId, list] of groups) {
    if (list.length < minAttempts) continue;
    const correct = list.filter((r) => r.is_correct).length;
    const accuracy = pct(correct, list.length);
    const avgTime = Math.round(list.reduce((s, r) => s + r.time_spent_sec, 0) / list.length);

    const wrongByQ = new Map<string, number>();
    for (const r of list) if (!r.is_correct) wrongByQ.set(r.question_id, (wrongByQ.get(r.question_id) ?? 0) + 1);
    const repeatedWrong = [...wrongByQ.values()].filter((n) => n >= 2).length;

    // Recent mistakes: wrong answers within the last 5 attempts of this chapter
    const recent = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-5);
    const recentWrong = recent.filter((r) => !r.is_correct).length;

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
    if (overallAvgTime > 0 && avgTime > overallAvgTime * 1.5 && avgTime > 60) {
      reasons.push(`Slow: ${avgTime}s per question vs ${Math.round(overallAvgTime)}s overall`);
      severity += 1;
    }
    if (recentWrong >= 3) {
      reasons.push(`${recentWrong} of your last ${recent.length} attempts were wrong`);
      severity += 1;
    }
    if (!reasons.length) continue;

    out.push({
      chapterId,
      chapter: list[0].chapter,
      subject: list[0].subject,
      attempted: list.length,
      accuracy,
      avgTime,
      repeatedWrong,
      reasons,
      severity: Math.round(severity * 10) / 10,
      suggestion: suggestionFor(list[0].chapter, accuracy, avgTime, overallAvgTime, repeatedWrong),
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
 * Improvement on comparable work: for each chapter with enough attempts, compare the
 * first `window` answers with the latest `window` answers.
 */
export function chapterImprovement(rows: AttemptRow[], window = 5) {
  const answered = rows.filter((r) => r.is_correct !== null).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const groups = new Map<string, AttemptRow[]>();
  for (const r of answered) {
    const g = groups.get(r.chapter_id) ?? [];
    g.push(r);
    groups.set(r.chapter_id, g);
  }
  const out: { chapter: string; subject: string; first: number; latest: number; change: number; attempts: number }[] = [];
  for (const list of groups.values()) {
    if (list.length < window * 2) continue;
    const first = list.slice(0, window);
    const latest = list.slice(-window);
    const f = pct(first.filter((r) => r.is_correct).length, window);
    const l = pct(latest.filter((r) => r.is_correct).length, window);
    out.push({ chapter: list[0].chapter, subject: list[0].subject, first: f, latest: l, change: Math.round((l - f) * 10) / 10, attempts: list.length });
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
