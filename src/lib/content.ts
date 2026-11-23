"use client";

import { renderMath } from "@/lib/render-math";
import type { ClientQuestion, Difficulty, ExamCode, Family, QType, RenderedQuestion } from "@/lib/types";

// Published content is a static bundle generated at build time (scripts/export-content.mjs)
// and served from the CDN. Answer keys are never part of it.

export interface SylTopic { id: string; name: string }
export interface SylChapter { id: string; slug: string; name: string; topics: SylTopic[] }
export interface SylSubject { id: string; family: Family; slug: string; name: string; sort_order: number; chapters: SylChapter[] }
export interface Template {
  id: string; exam: ExamCode; slug: string; name: string; duration_minutes: number;
  sections: { subject: string; single: number; multiple: number; numerical: number }[];
  marking: Record<string, { correct: number; wrong: number; partial?: number }>;
  instructions: string | null;
}
export interface Syllabus { subjects: SylSubject[]; templates: Template[]; generatedAt: string }

export interface IndexEntry {
  id: string; code: string; subject: string; chapter: string; topic: string | null;
  difficulty: Difficulty; qtype: QType; exams: ExamCode[]; sample: boolean; snippet: string; tags: string; year: number | null;
}

type RawIndex = [string, string, string, string, string | null, string, string, string[], number, string, string, number | null][];
type RawQuestion = {
  code: string; s: string; ch: string; t: string | null; d: Difficulty; y: QType; x: string; img: string | null;
  mk: number; ng: number; src: string | null; yr: number | null; sm: boolean; o: { l: string; b: string }[];
};

const DIFF: Record<string, Difficulty> = { e: "easy", m: "medium", h: "hard" };
const TYPE: Record<string, QType> = { s: "single", m: "multiple", n: "numerical" };
const EXAM: Record<string, ExamCode> = { jm: "jee_main", ja: "jee_advanced", n: "neet" };

const cache = new Map<string, Promise<unknown>>();
function getJson<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(path).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${path}`);
        return r.json();
      }).catch((e) => {
        cache.delete(path);
        throw e;
      })
    );
  }
  return cache.get(path) as Promise<T>;
}

export const loadSyllabus = () => getJson<Syllabus>("/content/syllabus.json");

export async function syllabusFor(family: Family) {
  const s = await loadSyllabus();
  return s.subjects.filter((x) => x.family === family);
}

/** Lookup tables: chapter id → names, subject id → name. */
export async function names() {
  const s = await loadSyllabus();
  const chapter = new Map<string, { name: string; subject: string; subjectId: string; family: Family }>();
  const subject = new Map<string, string>();
  const topic = new Map<string, string>();
  for (const sub of s.subjects) {
    subject.set(sub.id, sub.name);
    for (const c of sub.chapters) {
      chapter.set(c.id, { name: c.name, subject: sub.name, subjectId: sub.id, family: sub.family });
      for (const t of c.topics) topic.set(t.id, t.name);
    }
  }
  return { chapter, subject, topic };
}

export async function loadIndex(family: Family): Promise<IndexEntry[]> {
  const raw = await getJson<RawIndex>(`/content/index-${family}.json`);
  return raw.map((r) => ({
    id: r[0], code: r[1], subject: r[2], chapter: r[3], topic: r[4], difficulty: DIFF[r[5]], qtype: TYPE[r[6]],
    exams: r[7].map((e) => EXAM[e]), sample: r[8] === 1, snippet: r[9], tags: r[10], year: r[11],
  }));
}

let byId: Map<string, IndexEntry> | null = null;
async function indexById() {
  if (!byId) {
    const [a, b] = await Promise.all([loadIndex("jee"), loadIndex("neet")]);
    byId = new Map([...a, ...b].map((e) => [e.id, e]));
  }
  return byId;
}

/** Full questions (raw text) in the given order. Unknown/unpublished ids are skipped. */
export async function loadQuestions(ids: string[]): Promise<ClientQuestion[]> {
  const [idx, n] = await Promise.all([indexById(), names()]);
  const chapters = [...new Set(ids.map((id) => idx.get(id)?.chapter).filter(Boolean))] as string[];
  const files = await Promise.all(chapters.map((c) => getJson<Record<string, RawQuestion>>(`/content/q/${c}.json`).catch(() => ({}))));
  const all = Object.assign({}, ...files) as Record<string, RawQuestion>;
  return ids
    .filter((id) => all[id])
    .map((id) => {
      const q = all[id];
      return {
        id, code: q.code, qtype: q.y, difficulty: q.d, statement: q.x, image_url: q.img, marks: q.mk, negative_marks: q.ng,
        subject: n.subject.get(q.s) ?? "", chapter: n.chapter.get(q.ch)?.name ?? "", topic: q.t ? n.topic.get(q.t) ?? null : null,
        source: q.src, year: q.yr, is_sample: q.sm, options: q.o.map((o) => ({ label: o.l, body: o.b })),
      };
    });
}

export function render(q: ClientQuestion): RenderedQuestion {
  const { options, ...rest } = q;
  return { ...rest, statementHtml: renderMath(q.statement), options: options.map((o) => ({ label: o.label, html: renderMath(o.body) })) };
}

export async function loadRendered(ids: string[]) {
  return (await loadQuestions(ids)).map(render);
}

/** chapter id of a question (from the index), for grouping. */
export async function chapterOf(ids: string[]) {
  const idx = await indexById();
  return new Map(ids.map((id) => [id, idx.get(id)?.chapter ?? ""]));
}
