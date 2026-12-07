export type ExamCode = "jee_main" | "jee_advanced" | "neet";
export type Family = "jee" | "neet";
export type Difficulty = "easy" | "medium" | "hard";
export type QType = "single" | "multiple" | "numerical";
export type MistakeCategory = "conceptual" | "calculation" | "silly" | "formula" | "time_pressure" | "guessing";

export interface Profile {
  id: string;
  display_name: string;
  email: string | null;
  username?: string | null;
  target_exam: ExamCode | null;
  prep_start_date: string | null;
  target_exam_date: string | null;
  onboarded: boolean;
}

export interface QuestionOption {
  id: string;
  label: string;
  body: string;
  sort_order: number;
}

export interface Question {
  id: string;
  code: string;
  subject_id: string;
  chapter_id: string;
  topic_id: string | null;
  exams: ExamCode[];
  difficulty: Difficulty;
  qtype: QType;
  statement: string;
  image_url: string | null;
  marks: number;
  negative_marks: number;
  source: string | null;
  year: number | null;
  tags: string[];
  status: "draft" | "review" | "published";
  is_sample: boolean;
}

/** Question as shipped to the browser — never contains the answer key. */
export interface ClientQuestion {
  id: string;
  code: string;
  qtype: QType;
  difficulty: Difficulty;
  statement: string;
  image_url: string | null;
  marks: number;
  negative_marks: number;
  subject: string;
  chapter: string;
  topic: string | null;
  source: string | null;
  year: number | null;
  is_sample: boolean;
  options: { label: string; body: string }[];
}

export interface AnswerKey {
  correct_options: string[];
  numeric_value: number | null;
  numeric_tolerance: number;
}

export interface StudentResponse {
  options?: string[];
  numeric?: string;
}

export interface MarkingRule {
  correct: number;
  wrong: number;
  partial?: number;
}

export interface MarkingScheme {
  single: MarkingRule;
  multiple: MarkingRule;
  numerical: MarkingRule;
}

/** ClientQuestion with LaTeX pre-rendered on the server (keeps KaTeX out of the browser bundle). */
export interface RenderedQuestion extends Omit<ClientQuestion, "options"> {
  statementHtml: string;
  options: { label: string; html: string }[];
}
