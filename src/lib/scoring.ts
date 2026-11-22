import type { AnswerKey, MarkingRule, MarkingScheme, QType, StudentResponse } from "./types";

export interface Evaluation {
  attempted: boolean;
  isCorrect: boolean | null; // null when not attempted
  partial: boolean;
  marks: number;
}

export function normaliseResponse(qtype: QType, raw: unknown): StudentResponse {
  const r = (raw ?? {}) as StudentResponse;
  if (qtype === "numerical") {
    const n = typeof r.numeric === "string" ? r.numeric.trim().slice(0, 32) : "";
    return n ? { numeric: n } : {};
  }
  const opts = Array.isArray(r.options)
    ? Array.from(new Set(r.options.filter((o): o is string => typeof o === "string" && /^[A-Z]$/.test(o)))).sort()
    : [];
  if (qtype === "single") return opts.length ? { options: [opts[0]] } : {};
  return opts.length ? { options: opts } : {};
}

export function isAttempted(qtype: QType, r: StudentResponse): boolean {
  if (qtype === "numerical") return Boolean(r.numeric && r.numeric.trim() !== "");
  return Boolean(r.options && r.options.length > 0);
}

/**
 * Evaluate a response against the answer key.
 * Multiple-correct follows JEE Advanced-style partial marking:
 *  - all correct options and nothing wrong → full marks
 *  - any wrong option chosen → negative marks
 *  - subset of correct options, nothing wrong → `partial` marks per correct option chosen
 */
export function evaluate(qtype: QType, key: AnswerKey, response: StudentResponse, rule: MarkingRule): Evaluation {
  if (!isAttempted(qtype, response)) return { attempted: false, isCorrect: null, partial: false, marks: 0 };

  if (qtype === "numerical") {
    const value = Number(response.numeric);
    if (!Number.isFinite(value) || key.numeric_value === null || key.numeric_value === undefined) {
      return { attempted: true, isCorrect: false, partial: false, marks: rule.wrong };
    }
    const tol = Math.max(0, Number(key.numeric_tolerance) || 0) + 1e-9;
    const ok = Math.abs(value - Number(key.numeric_value)) <= tol;
    return { attempted: true, isCorrect: ok, partial: false, marks: ok ? rule.correct : rule.wrong };
  }

  const chosen = new Set(response.options ?? []);
  const correct = new Set(key.correct_options);

  if (qtype === "single") {
    const ok = chosen.size === 1 && correct.has([...chosen][0]);
    return { attempted: true, isCorrect: ok, partial: false, marks: ok ? rule.correct : rule.wrong };
  }

  const anyWrong = [...chosen].some((o) => !correct.has(o));
  if (anyWrong) return { attempted: true, isCorrect: false, partial: false, marks: rule.wrong };
  if (chosen.size === correct.size) return { attempted: true, isCorrect: true, partial: false, marks: rule.correct };
  // strict subset of correct options
  const partialMarks = (rule.partial ?? 0) * chosen.size;
  return { attempted: true, isCorrect: false, partial: true, marks: partialMarks };
}

/** Marking rule from the question's own marks (used outside mock tests). */
export function questionRule(marks: number, negative: number, qtype: QType): MarkingRule {
  return { correct: Number(marks), wrong: -Math.abs(Number(negative)), partial: qtype === "multiple" ? 1 : 0 };
}

export function ruleFor(scheme: MarkingScheme, qtype: QType): MarkingRule {
  const r = scheme?.[qtype];
  if (!r) return { correct: 4, wrong: -1, partial: 0 };
  return { correct: Number(r.correct), wrong: Number(r.wrong), partial: Number(r.partial ?? 0) };
}

export function formatAnswer(qtype: QType, key: AnswerKey): string {
  if (qtype === "numerical") {
    const tol = Number(key.numeric_tolerance) || 0;
    return tol > 0 ? `${key.numeric_value} (± ${tol})` : `${key.numeric_value}`;
  }
  return key.correct_options.join(", ");
}

export function formatResponse(qtype: QType, r: StudentResponse | null | undefined): string {
  if (!r) return "—";
  if (qtype === "numerical") return r.numeric ?? "—";
  return r.options?.length ? r.options.join(", ") : "—";
}
