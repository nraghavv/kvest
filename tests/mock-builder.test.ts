import { describe, expect, it } from "vitest";
import { autoPick, computeHotness, isPyq, orderPicks, type BQ } from "@/lib/mock-builder";

let n = 0;
function q(p: Partial<BQ>): BQ {
  n++;
  return {
    id: `q${n}`, code: `KQ-${n}`, subjectId: "phy", chapterId: "mech", topicId: null, difficulty: "medium", qtype: "single",
    exams: ["jee_main"], year: null, tags: [], source: null, isSample: false, status: "published", snippet: "", used: 0, live: true, ...p,
  };
}
function seeded(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

describe("hotness", () => {
  it("ranks chapters by recency-weighted PYQ frequency within a subject", () => {
    const qs = [
      ...Array.from({ length: 6 }, () => q({ chapterId: "mech", tags: ["pyq"], year: 2026 })),
      ...Array.from({ length: 2 }, () => q({ chapterId: "optics", tags: ["pyq"], year: 2026 })),
      ...Array.from({ length: 6 }, () => q({ chapterId: "modern", tags: ["pyq"], year: 2022 })),
      q({ chapterId: "waves" }),
    ];
    const h = computeHotness(qs);
    expect(h.chapter.get("mech")).toBe(1);
    expect(h.chapter.get("optics")!).toBeCloseTo(2 / 6);
    expect(h.chapter.get("modern")!).toBeCloseTo(0.8 ** 4);
    expect(h.chapter.get("waves")).toBe(0);
  });

  it("treats a subject with no PYQs as neutral", () => {
    const h = computeHotness([q({ subjectId: "chem", chapterId: "org" })]);
    expect(h.chapter.get("org")).toBe(0.5);
  });

  it("recognises PYQs by tag or by year", () => {
    expect(isPyq({ tags: ["PYQ"], year: null, isSample: false })).toBe(true);
    expect(isPyq({ tags: [], year: 2025, isSample: false })).toBe(true);
    expect(isPyq({ tags: [], year: 2025, isSample: true })).toBe(false);
  });
});

describe("autoPick", () => {
  const pool = [
    ...Array.from({ length: 30 }, (_, i) => q({ chapterId: "mech", tags: ["pyq"], year: 2026, difficulty: (["easy", "medium", "hard"] as const)[i % 3] })),
    ...Array.from({ length: 30 }, (_, i) => q({ chapterId: "optics", difficulty: (["easy", "medium", "hard"] as const)[i % 3] })),
    ...Array.from({ length: 8 }, () => q({ chapterId: "mech", qtype: "numerical", tags: ["pyq"], year: 2025 })),
  ];
  const hot = computeHotness(pool);
  const base = { mix: { easy: 3, medium: 5, hard: 2 }, pyqOnly: false, avoidUsed: true, chapters: [] as string[] };

  it("fills each row with distinct questions of the right type and favours hot chapters", () => {
    const r = autoPick(pool, hot, { ...base, plan: [{ subjectId: "phy", section: "Physics", qtype: "single", count: 20 }, { subjectId: "phy", section: "Physics", qtype: "numerical", count: 5 }], random: seeded() });
    expect(r.picks).toHaveLength(25);
    expect(new Set(r.picks.map((p) => p.id)).size).toBe(25);
    const byId = new Map(pool.map((x) => [x.id, x]));
    const singles = r.picks.slice(0, 20).map((p) => byId.get(p.id)!);
    expect(singles.every((x) => x.qtype === "single")).toBe(true);
    const mech = singles.filter((x) => x.chapterId === "mech").length;
    expect(mech).toBeGreaterThan(10);
    expect(mech).toBeLessThan(20); // the cold chapter still gets some questions
    expect(r.shortfalls).toEqual([]);
  });

  it("steers towards the difficulty mix", () => {
    const r = autoPick(pool, hot, { ...base, plan: [{ subjectId: "phy", section: "Physics", qtype: "single", count: 20 }], random: seeded(3) });
    const byId = new Map(pool.map((x) => [x.id, x]));
    const d = { easy: 0, medium: 0, hard: 0 };
    for (const p of r.picks) d[byId.get(p.id)!.difficulty]++;
    expect(d.medium).toBeGreaterThanOrEqual(8);
    expect(d.hard).toBeLessThanOrEqual(6);
  });

  it("reports shortfalls and respects PYQ-only, chapter limits and exclusions", () => {
    const r = autoPick(pool, hot, { ...base, pyqOnly: true, plan: [{ subjectId: "phy", section: "Physics", qtype: "numerical", count: 10 }], random: seeded() });
    expect(r.picks).toHaveLength(8);
    expect(r.shortfalls).toEqual([{ section: "Physics", qtype: "numerical", wanted: 10, got: 8 }]);
    const only = autoPick(pool, hot, { ...base, chapters: ["optics"], exclude: new Set([pool[30].id]), plan: [{ subjectId: "phy", section: "Physics", qtype: "single", count: 29 }], random: seeded() });
    const byId = new Map(pool.map((x) => [x.id, x]));
    expect(only.picks.every((p) => byId.get(p.id)!.chapterId === "optics" && p.id !== pool[30].id)).toBe(true);
    expect(only.picks).toHaveLength(29);
  });

  it("orders picks by section then question type", () => {
    const a = q({ subjectId: "m", qtype: "numerical" }), b = q({ subjectId: "m" }), c = q({});
    const byId = new Map([a, b, c].map((x) => [x.id, x]));
    const out = orderPicks([{ id: a.id, section: "Maths" }, { id: c.id, section: "Physics" }, { id: b.id, section: "Maths" }], byId, ["Physics", "Maths"]);
    expect(out.map((p) => p.id)).toEqual([c.id, b.id, a.id]);
  });
});
