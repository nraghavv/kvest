"use client";

import { sb } from "@/lib/supabase";

export async function setBookmark(questionId: string, on: boolean, userId: string) {
  if (on) {
    const { error } = await sb().from("bookmarks").insert({ user_id: userId, question_id: questionId });
    if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
  } else {
    const { error } = await sb().from("bookmarks").delete().eq("user_id", userId).eq("question_id", questionId);
    if (error) throw new Error(error.message);
  }
  return on;
}
