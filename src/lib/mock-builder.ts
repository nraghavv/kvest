import type { Difficulty, ExamCode, QType } from "@/lib/types";

/** A question as the mock builder sees it (admin-only data straight from the database). */
export interface BQ {
  id: string;
  code: string;
  subjectId: string;
  chapterId: string;
  topicId: string | null;
  difficulty: Difficulty;
  qtype: QType;
  exams: ExamCode[];
  year: number | null;
  tags: string[];
  source: string | null;
  isSample: boolean;
  status: "draft" | "review" | "published";
  snippet: string;
  /** number of other official mocks already using it */
  used: number;
  /** present in the static bundle students currently load */
  live: boolean;
}

export const QTYPE_ORDER: QType[] = ["single", "multiple", "numerical"];

/** Real past-paper question: tagged `pyq`, or carries an exam year and is not a sample. */
export function isPyq(q: Pick<BQ, "tags" | "year" | "isSample">) {
  return q.tags.some((t) => t.toLowerCase() === "pyq") || (q.year != null && !q.isSample);
}

export interface Hotness {
  /** 0..1 per chapter, relative to the hottest chapter of the same subject */
  chapter: Map<string, number>;
  topic: Map<string, number>;
  /** 0..100 per question */
  question: Map<string, number>;
  latestYear: number | null;
}

/** Weight of a PYQ by age: the latest year counts 1, each older year 0.8×. */
function recency(year: number | null, latest: number | null) {
  if (year == null || latest == null) return 0.5;
  return Math.pow(0.8, Math.max(0, latest - year));
}

/**
 * "Hotness" = how often (and how recently) a chapter/topic shows up in past papers.
 * A question is hot when its chapter and topic are hot, and hotter still if it is itself a recent PYQ.
 */
export function computeHotness(qs: BQ[]): Hotness {
  const pyqs = qs.filter(isPyq);
  const years = pyqs.map((q) => q.year).filter((y): y is number => y != null);
  const latest = years.length ? Math.max(...years) : null;

  const chRaw = new Map<string, number>();
  const tpRaw = new Map<string, number>();
  const chSubject = new Map<string, string>();
  const tpSubject = new Map<string, string>();
  for (const q of qs) {
    chSubject.set(q.chapterId, q.subjectId);
    if (q.topicId) tpSubject.set(q.topicId, q.subjectId);
  }
  for (const q of pyqs) {
    const w = recency(q.year, latest);
    chRaw.set(q.chapterId, (chRaw.get(q.chapterId) ?? 0) + w);
    if (q.topicId) tpRaw.set(q.topicId, (tpRaw.get(q.topicId) ?? 0) + w);
  }
  const normalise = (raw: Map<string, number>, owner: Map<string, string>) => {
    const max = new Map<string, number>();
    for (const [k, v] of raw) {
      const s = owner.get(k) ?? "";
      max.set(s, Math.max(max.get(s) ?? 0, v));
    }
    const out = new Map<string, number>();
    for (const [k, s] of owner) {
      const m = max.get(s) ?? 0;
      // A subject with no PYQs at all is neutral rather than cold.
      out.set(k, m > 0 ? (raw.get(k) ?? 0) / m : 0.5);
    }
    return out;
  };
  const chapter = normalise(chRaw, chSubject);
  const topic = normalise(tpRaw, tpSubject);

  const question = new Map<string, number>();
  for (const q of qs) {
    const hc = chapter.get(q.chapterId) ?? 0.5;
    const ht = q.topicId ? topic.get(q.topicId) ?? hc : hc;
    const self = isPyq(q) ? recency(q.year, latest) : 0;
    question.set(q.id, Math.round(100 * (0.5 * hc + 0.25 * ht + 0.25 * self)));
  }
  return { chapter, topic, question, latestYear: latest };
}

export function hotLabel(score: number) {
  return score >= 70 ? "Hot" : score >= 40 ? "Warm" : "Cool";
}

export interface PlanRow {
  subjectId: string;
  /** section label shown to students, e.g. "Physics" */
  section: string;
  qtype: QType;
  count: number;
}

export interface AutoOptions {
  plan: PlanRow[];
  /** fractions, need not sum to 1 */
  mix: Record<Difficulty, number>;
  pyqOnly: boolean;
  avoidUsed: boolean;
  /** restrict to these chapters (empty = all) */
  chapters: string[];
  /** questions that must not be picked (e.g. already in the list) */
  exclude?: Set<string>;
  random?: () => number;
}

export interface MockPick { id: string; section: string }
export interface AutoResult { picks: MockPick[]; shortfalls: { section: string; qtype: QType; wanted: number; got: number }[] }

function weightedIndex(weights: number[], rnd: () => number) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return Math.floor(rnd() * weights.length);
  let r = rnd() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Auto-pick questions for each plan row:
 * 1. split the row's count across chapters in proportion to chapter hotness (D'Hondt, so every
 *    available chapter still has a chance and no chapter is over-filled);
 * 2. inside a chapter, draw questions at random weighted by question hotness, steering towards the
 *    requested difficulty mix and away from questions already used in other mocks.
 */
export function autoPick(pool: BQ[], hot: Hotness, opts: AutoOptions): AutoResult {
  const rnd = opts.random ?? Math.random;
  const taken = new Set(opts.exclude ?? []);
  const chapterSet = new Set(opts.chapters);
  const picks: MockPick[] = [];
  const shortfalls: AutoResult["shortfalls"] = [];
  const mixTotal = opts.mix.easy + opts.mix.medium + opts.mix.hard || 1;

  for (const row of opts.plan) {
    if (row.count <= 0) continue;
    const candidates = pool.filter((q) =>
      q.subjectId === row.subjectId && q.qtype === row.qtype && !taken.has(q.id) &&
      (!opts.pyqOnly || isPyq(q)) && (!chapterSet.size || chapterSet.has(q.chapterId)));
    const byChapter = new Map<string, BQ[]>();
    for (const q of candidates) byChapter.set(q.chapterId, [...(byChapter.get(q.chapterId) ?? []), q]);

    // 1. chapter quotas
    const quota = new Map<string, number>();
    let want = Math.min(row.count, candidates.length);
    while (want-- > 0) {
      let best: string | null = null;
      let bestScore = -1;
      for (const [ch, list] of byChapter) {
        const got = quota.get(ch) ?? 0;
        if (got >= list.length) continue;
        const score = (0.3 + (hot.chapter.get(ch) ?? 0.5)) / (got + 1);
        if (score > bestScore || (score === bestScore && rnd() < 0.5)) { best = ch; bestScore = score; }
      }
      if (!best) break;
      quota.set(best, (quota.get(best) ?? 0) + 1);
    }

    // 2. draw inside chapters, interleaved so the difficulty steering sees the whole section
    const slots = [...quota].flatMap(([ch, n]) => Array.from({ length: n }, () => ch));
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const target = {
      easy: (opts.mix.easy / mixTotal) * slots.length,
      medium: (opts.mix.medium / mixTotal) * slots.length,
      hard: (opts.mix.hard / mixTotal) * slots.length,
    };
    const have = { easy: 0, medium: 0, hard: 0 };
    const rowPicks: string[] = [];
    for (const ch of slots) {
      const list = (byChapter.get(ch) ?? []).filter((q) => !taken.has(q.id));
      if (!list.length) continue;
      const weights = list.map((q) => {
        const t = target[q.difficulty];
        const diff = Math.max(0.1, (t - have[q.difficulty] + 0.5) / (t + 0.5));
        const used = opts.avoidUsed && q.used > 0 ? 0.15 : 1;
        return (0.2 + (hot.question.get(q.id) ?? 50) / 100) * diff * used;
      });
      const q = list[weightedIndex(weights, rnd)];
      taken.add(q.id);
      have[q.difficulty]++;
      rowPicks.push(q.id);
    }
    if (rowPicks.length < row.count) shortfalls.push({ section: row.section, qtype: row.qtype, wanted: row.count, got: rowPicks.length });
    picks.push(...rowPicks.map((id) => ({ id, section: row.section })));
  }
  return { picks, shortfalls };
}

/** Exam-style order: by section order, then single → multiple → numerical, keeping the user's order within a group. */
export function orderPicks(picks: MockPick[], byId: Map<string, BQ>, sectionOrder: string[]): MockPick[] {
  const rank = (s: string) => {
    const i = sectionOrder.indexOf(s);
    return i < 0 ? sectionOrder.length : i;
  };
  return picks
    .map((p, i) => ({ p, i }))
    .sort((a, b) =>
      rank(a.p.section) - rank(b.p.section) ||
      a.p.section.localeCompare(b.p.section) ||
      QTYPE_ORDER.indexOf(byId.get(a.p.id)?.qtype ?? "single") - QTYPE_ORDER.indexOf(byId.get(b.p.id)?.qtype ?? "single") ||
      a.i - b.i)
    .map((x) => x.p);
}

const TEX: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", theta: "θ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", omega: "ω",
  epsilon: "ε", epsilon_0: "ε₀", phi: "φ", rho: "ρ", tau: "τ", infty: "∞", int: "∫", sum: "Σ", in: "∈", times: "×", cdot: "·",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", to: "→", rightarrow: "→", rightleftharpoons: "⇌", pm: "±", circ: "°",
  sin: "sin", cos: "cos", tan: "tan", log: "log", ln: "ln", lim: "lim", det: "det", vec: "", hat: "", mathrm: "", text: "", mathbb: "",
};

/** Turn LaTeX/markup into readable plain text for a one-line preview. */
export function plainSnippet(s: string, max = 150) {
  const tex = (m: string) => {
    let t = m;
    for (let i = 0; i < 3; i++) t = t.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)");
    return t.replace(/\\([{}$%&_])/g, "$1").replace(/\\([a-zA-Z]+)/g, (_, c: string) => (c in TEX ? TEX[c] : "") + " ")
      .replace(/\\[,;!: ]/g, " ").replace(/[{}]/g, "").replace(/\^/g, "^").replace(/_/g, "");
  };
  const t = s.replace(/\$\$([^$]*)\$\$|\$((?:\\\$|[^$])*)\$/g, (_, a?: string, b?: string) => tex(a ?? b ?? ""))
    .replace(/\*\*/g, "").replace(/\s+/g, " ").replace(/\s([,.)])/g, "$1").replace(/\(\s/g, "(").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}
