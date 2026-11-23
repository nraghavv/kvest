import { describe, expect, it } from "vitest";
import { chapterImprovement, currentStreak, detectWeaknesses, longestStreak, summarise, weeklyTrend, type RecentRow, type StatRow } from "@/lib/analytics";

const stat = (chapter_id: string, chapter: string, attempted: number, correct: number, extra: Partial<StatRow> = {}): StatRow => ({
  chapter_id, chapter, subject: "Physics", difficulty: "easy", attempted, correct, unattempted: 0, time_sum: attempted * 60, ...extra,
});
const recent = (chapter_id: string, ok: boolean, i: number): RecentRow => ({
  question_id: `q${i}`, chapter_id, is_correct: ok, created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
});

describe("analytics", () => {
  it("summarises aggregate rows", () => {
    const s = summarise([stat("c1", "A", 4, 2, { unattempted: 3 }), stat("c2", "B", 6, 5, { difficulty: "hard" })]);
    expect(s).toMatchObject({ attempted: 10, correct: 7, incorrect: 3, unattempted: 3, accuracy: 70, avgTime: 60 });
  });

  it("streaks", () => {
    expect(currentStreak(["2026-01-03", "2026-01-02", "2026-01-01"], "2026-01-03")).toBe(3);
    expect(currentStreak(["2026-01-02", "2026-01-01"], "2026-01-03")).toBe(2);
    expect(currentStreak(["2026-01-01"], "2026-01-03")).toBe(0);
    expect(longestStreak(["2026-01-01", "2026-01-02", "2026-01-05"])).toBe(2);
  });

  it("weekly trend from daily activity", () => {
    const t = weeklyTrend([{ day: "2026-01-05", attempted: 10, correct: 5 }, { day: "2026-01-06", attempted: 10, correct: 10 }, { day: "2026-01-12", attempted: 4, correct: 1 }]);
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ attempted: 20, accuracy: 75 });
  });

  it("detects weak chapters deterministically", () => {
    const rows = [stat("c1", "Rotational Motion", 4, 1), stat("c2", "Optics", 3, 3)];
    const w = detectWeaknesses(rows, new Map([["c1", 1]]), [recent("c1", false, 1), recent("c1", false, 2), recent("c1", false, 3)]);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ chapter: "Rotational Motion", accuracy: 25, repeatedWrong: 1 });
    expect(w[0].reasons.some((r) => r.includes("last 3"))).toBe(true);
    expect(w[0].suggestion).toContain("Rotational Motion is 25%");
  });

  it("compares first and latest windows only when comparable", () => {
    const rows = [stat("c1", "Optics", 10, 5)];
    const latest = Array.from({ length: 5 }, (_, i) => recent("c1", true, 10 + i));
    expect(chapterImprovement(rows, [{ chapter_id: "c1", n: 5, correct: 0 }], latest)[0]).toMatchObject({ first: 0, latest: 100, change: 100 });
    expect(chapterImprovement([stat("c1", "Optics", 6, 3)], [{ chapter_id: "c1", n: 5, correct: 0 }], latest)).toHaveLength(0);
  });
});
