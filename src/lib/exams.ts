import type { Difficulty, ExamCode, Family, MistakeCategory, QType } from "./types";

export const EXAMS: { code: ExamCode; label: string; short: string; family: Family }[] = [
  { code: "jee_main", label: "JEE Main", short: "JEE Main", family: "jee" },
  { code: "jee_advanced", label: "JEE Advanced", short: "JEE Adv", family: "jee" },
  { code: "neet", label: "NEET UG", short: "NEET", family: "neet" },
];

export function examLabel(code: string | null | undefined): string {
  return EXAMS.find((e) => e.code === code)?.label ?? "—";
}

export function examFamily(code: string | null | undefined): Family {
  return code === "neet" ? "neet" : "jee";
}

export function isExamCode(v: unknown): v is ExamCode {
  return v === "jee_main" || v === "jee_advanced" || v === "neet";
}

export const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

export const QTYPES: { value: QType; label: string }[] = [
  { value: "single", label: "Single correct" },
  { value: "multiple", label: "Multiple correct" },
  { value: "numerical", label: "Numerical" },
];

export function qtypeLabel(t: string) {
  return QTYPES.find((q) => q.value === t)?.label ?? t;
}

export const MISTAKE_CATEGORIES: { value: MistakeCategory; label: string; hint: string }[] = [
  { value: "conceptual", label: "Conceptual", hint: "I misunderstood the idea" },
  { value: "calculation", label: "Calculation", hint: "Arithmetic or algebra slip" },
  { value: "silly", label: "Silly mistake", hint: "Misread or careless" },
  { value: "formula", label: "Formula forgotten", hint: "Couldn't recall the formula" },
  { value: "time_pressure", label: "Time pressure", hint: "Rushed it" },
  { value: "guessing", label: "Guessing", hint: "I guessed" },
];

export function mistakeLabel(v: string | null | undefined) {
  return MISTAKE_CATEGORIES.find((m) => m.value === v)?.label ?? "Unclassified";
}
