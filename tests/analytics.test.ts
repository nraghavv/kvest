import { describe, expect, it } from "vitest";
import { chapterImprovement, currentStreak, detectWeaknesses, longestStreak, summarise, weeklyTrend, type StatRow, type TrendRow } from "@/lib/analytics";

const stat = (chapter_id: string, chapter: string, attempted: number, correct: number, extra: Partial<StatRow> = {}): StatRow => ({
  chapter_id, chapter, subject: "Physics", difficulty: "easy", attempted, correct, unattempted: 0, time_sum: attempted * 60, ...extra,
});
const trend = (chapter_id: string, first_n: number, first_correct: number, recent_bits: number, recent_n: number): TrendRow => ({
  chapter_id, first_n, first_correct, recent_bits, recent_n,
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
    const w = detectWeaknesses(rows, new Map([["c1", 1]]), [trend("c1", 4, 1, 0b0001, 4)]);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ chapter: "Rotational Motion", accuracy: 25, repeatedWrong: 1 });
    expect(w[0].reasons.some((r) => r.includes("3 of your last 4"))).toBe(true);
    expect(w[0].suggestion).toContain("Rotational Motion is 25%");
  });

  it("compares first and latest windows only when comparable", () => {
    const rows = [stat("c1", "Optics", 10, 5)];
    expect(chapterImprovement(rows, [trend("c1", 5, 0, 0b11111, 5)])[0]).toMatchObject({ first: 0, latest: 100, change: 100 });
    expect(chapterImprovement([stat("c1", "Optics", 6, 3)], [trend("c1", 5, 0, 0b11111, 5)])).toHaveLength(0);
  });
});
