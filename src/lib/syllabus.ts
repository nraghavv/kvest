import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Family } from "@/lib/types";

export interface SyllabusTopic { id: string; name: string }
export interface SyllabusChapter { id: string; name: string; slug: string; topics: SyllabusTopic[] }
export interface SyllabusSubject { id: string; name: string; slug: string; family: Family; chapters: SyllabusChapter[] }

export async function loadSyllabus(supabase: SupabaseClient, family?: Family): Promise<SyllabusSubject[]> {
  let q = supabase
    .from("subjects")
    .select("id, name, slug, family, sort_order, chapters(id, name, slug, sort_order, topics(id, name, sort_order))")
    .order("sort_order");
  if (family) q = q.eq("family", family);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  type T = { id: string; name: string; sort_order: number };
  type C = T & { slug: string; topics: T[] };
  type S = T & { slug: string; family: Family; chapters: C[] };
  return ((data ?? []) as S[]).map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    family: s.family,
    chapters: [...(s.chapters ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        topics: [...(c.topics ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((t) => ({ id: t.id, name: t.name })),
      })),
  }));
}
