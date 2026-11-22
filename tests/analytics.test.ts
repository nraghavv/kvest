import { describe, expect, it } from "vitest";
import { chapterImprovement, currentStreak, detectWeaknesses, longestStreak, summarise, type AttemptRow } from "@/lib/analytics";

function row(i: number, ok: boolean | null, chapter = "c1", q = `q${i}`, time = 60): AttemptRow {
  return {
    question_id: q,
    is_correct: ok,
    time_spent_sec: time,
    created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    difficulty: "easy",
    subject: "Physics",
    chapter_id: chapter,
    chapter: chapter === "c1" ? "Rotational Motion" : "Optics",
    source: "practice",
  };
}

describe("analytics", () => {
  it("summarises accuracy excluding unattempted", () => {
    const s = summarise([row(1, true), row(2, false), row(3, null)]);
    expect(s).toMatchObject({ attempted: 2, correct: 1, incorrect: 1, unattempted: 1, accuracy: 50 });
  });

  it("streaks", () => {
    expect(currentStreak(["2026-01-03", "2026-01-02", "2026-01-01"], "2026-01-03")).toBe(3);
    expect(currentStreak(["2026-01-02", "2026-01-01"], "2026-01-03")).toBe(2);
    expect(currentStreak(["2026-01-01"], "2026-01-03")).toBe(0);
    expect(longestStreak(["2026-01-01", "2026-01-02", "2026-01-05"])).toBe(2);
  });

  it("detects weak chapters deterministically", () => {
    const rows = [row(1, false, "c1", "qa"), row(2, false, "c1", "qa"), row(3, true, "c1"), row(4, false, "c1"), row(5, true, "c2"), row(6, true, "c2"), row(7, true, "c2")];
    const w = detectWeaknesses(rows);
    expect(w).toHaveLength(1);
    expect(w[0].chapter).toBe("Rotational Motion");
    expect(w[0].accuracy).toBe(25);
    expect(w[0].repeatedWrong).toBe(1);
    expect(w[0].suggestion).toContain("Rotational Motion is 25%");
  });

  it("compares first and latest windows only when comparable", () => {
    const rows = [...Array.from({ length: 5 }, (_, i) => row(i, false)), ...Array.from({ length: 5 }, (_, i) => row(10 + i, true))];
    expect(chapterImprovement(rows)[0]).toMatchObject({ first: 0, latest: 100, change: 100 });
    expect(chapterImprovement(rows.slice(0, 6))).toHaveLength(0);
  });
});
