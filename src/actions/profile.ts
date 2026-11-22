"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";

export type ProfileState = { error?: string; message?: string } | undefined;

const dateOrEmpty = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date");

const schema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  targetExam: z.enum(["jee_main", "jee_advanced", "neet"], { message: "Choose your target exam" }),
  prepStart: dateOrEmpty,
  examDate: dateOrEmpty,
});

function parse(formData: FormData) {
  return schema.safeParse({
    displayName: formData.get("displayName"),
    targetExam: formData.get("targetExam"),
    prepStart: formData.get("prepStart") ?? "",
    examDate: formData.get("examDate") ?? "",
  });
}

export async function completeOnboardingAction(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      target_exam: parsed.data.targetExam,
      prep_start_date: parsed.data.prepStart ?? new Date().toISOString().slice(0, 10),
      target_exam_date: parsed.data.examDate,
      onboarded: true,
    })
    .eq("id", user.id);
  if (error) return { error: error.message };
  redirect("/dashboard?welcome=1");
}

export async function updateProfileAction(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      target_exam: parsed.data.targetExam,
      prep_start_date: parsed.data.prepStart,
      target_exam_date: parsed.data.examDate,
    })
    .eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Preferences saved." };
}
