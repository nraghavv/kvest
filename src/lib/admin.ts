"use client";

import { rpc } from "@/lib/api";
import { sb } from "@/lib/supabase";
import type { Family } from "@/lib/types";

export interface AdminSyllabus {
  id: string; name: string; slug: string; family: Family;
  chapters: { id: string; name: string; slug: string; topics: { id: string; name: string }[] }[];
}

/** Live syllabus straight from the database (the static bundle only updates on rebuild). */
export async function adminSyllabus(): Promise<AdminSyllabus[]> {
  const [s, c, t] = await Promise.all([
    sb().from("subjects").select("id, name, slug, family, sort_order").order("sort_order"),
    sb().from("chapters").select("id, name, slug, subject_id, sort_order").order("sort_order"),
    sb().from("topics").select("id, name, chapter_id, sort_order").order("sort_order"),
  ]);
  for (const r of [s, c, t]) if (r.error) throw new Error(r.error.message);
  return (s.data ?? []).map((sub) => ({
    id: sub.id, name: sub.name, slug: sub.slug, family: sub.family,
    chapters: (c.data ?? []).filter((x) => x.subject_id === sub.id).map((ch) => ({
      id: ch.id, name: ch.name, slug: ch.slug,
      topics: (t.data ?? []).filter((x) => x.chapter_id === ch.id).map((tp) => ({ id: tp.id, name: tp.name })),
    })),
  }));
}

export interface QuestionPayload {
  id?: string;
  subjectId: string; chapterId: string; topicId: string | null;
  exams: string[]; difficulty: string; qtype: "single" | "multiple" | "numerical";
  statement: string; imageUrl: string | null;
  options: { label: string; body: string }[]; correct: string[];
  numericValue: number | null; tolerance: number;
  marks: number; negativeMarks: number;
  source: string | null; year: number | null; tags: string[];
  status: "draft" | "review" | "published"; solution: string;
}

export const saveQuestion = (p: QuestionPayload) => rpc<string>("admin_save_question", { p });

export async function loadQuestionForEdit(id: string): Promise<(QuestionPayload & { id: string; code: string; is_sample: boolean }) | null> {
  const q = await rpc<Record<string, unknown> | null>("admin_get_question", { p_id: id });
  if (!q) return null;
  return {
    id: q.id as string, code: q.code as string, is_sample: Boolean(q.is_sample),
    subjectId: q.subject_id as string, chapterId: q.chapter_id as string, topicId: (q.topic_id as string) ?? null,
    exams: (q.exams as string[]) ?? [], difficulty: q.difficulty as string, qtype: q.qtype as QuestionPayload["qtype"],
    statement: q.statement as string, imageUrl: (q.image_url as string) ?? null,
    options: (q.options as { label: string; body: string }[]) ?? [], correct: (q.correct as string[]) ?? [],
    numericValue: q.numeric_value === null || q.numeric_value === undefined ? null : Number(q.numeric_value),
    tolerance: Number(q.numeric_tolerance ?? 0), marks: Number(q.marks), negativeMarks: Number(q.negative_marks),
    source: (q.source as string) ?? null, year: (q.year as number) ?? null, tags: (q.tags as string[]) ?? [],
    status: q.status as QuestionPayload["status"], solution: (q.solution as string) ?? "",
  };
}

export async function uploadImage(file: File): Promise<string> {
  const types: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
  const ext = types[file.type];
  if (!ext) throw new Error("Use PNG, JPEG, WebP or GIF");
  if (file.size > 1024 * 1024) throw new Error("Images must be under 1 MB");
  const path = `q/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from("question-images").upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return sb().storage.from("question-images").getPublicUrl(path).data.publicUrl;
}

export const requestRebuild = () => rpc<string>("request_site_rebuild");
