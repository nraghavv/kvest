"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";

const uuid = z.string().uuid();
const category = z.enum(["conceptual", "calculation", "silly", "formula", "time_pressure", "guessing"]).nullable();

/** Student-chosen reason for a mistake. Kvest never infers this automatically. */
export async function classifyMistakeAction(questionId: string, value: string | null) {
  const user = await requireUser();
  const id = uuid.safeParse(questionId);
  const cat = category.safeParse(value || null);
  if (!id.success || !cat.success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("mistake_book").update({ category: cat.data }).eq("user_id", user.id).eq("question_id", id.data);
  revalidatePath("/mistakes");
  return { ok: !error };
}

export async function setRevisedAction(questionId: string, revised: boolean) {
  const user = await requireUser();
  const id = uuid.safeParse(questionId);
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase
    .from("mistake_book")
    .update({ revised, revised_at: revised ? new Date().toISOString() : null })
    .eq("user_id", user.id)
    .eq("question_id", id.data);
  revalidatePath("/mistakes");
  return { ok: !error };
}

export async function saveMistakeNoteAction(questionId: string, note: string) {
  const user = await requireUser();
  const id = uuid.safeParse(questionId);
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("mistake_book").update({ note: note.slice(0, 500) || null }).eq("user_id", user.id).eq("question_id", id.data);
  return { ok: !error };
}

export async function removeMistakeAction(questionId: string) {
  const user = await requireUser();
  const id = uuid.safeParse(questionId);
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  await supabase.from("mistake_book").delete().eq("user_id", user.id).eq("question_id", id.data);
  revalidatePath("/mistakes");
  return { ok: true };
}
