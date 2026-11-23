"use client";

import Link from "next/link";
import { FileUp, ListTree, PenSquare, Timer } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

export default function AdminHome() {
  const { data: counts } = useAsync(() =>
    Promise.all((["draft", "review", "published"] as const).map(async (s) => {
      const { count } = await sb().from("questions").select("id", { count: "exact", head: true }).eq("status", s);
      return [s, count ?? 0] as const;
    })), []);
  return (
    <>
      <PageHeader eyebrow="Content manager" title="Curate the question bank" description="This area manages question content only. It intentionally has no view of student performance." />
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {(counts ?? [["draft", "…"], ["review", "…"], ["published", "…"]]).map(([s, n]) => (
          <Link key={s} href={`/admin/questions/?status=${s}`} className="rounded-2xl border border-line bg-surface p-4 hover:border-line-strong">
            <p className="text-sm capitalize text-muted">{s === "review" ? "In review" : s}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{n}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/admin/question/", icon: PenSquare, t: "Write a question", d: "With LaTeX preview, images and solution" },
          { href: "/admin/syllabus/", icon: ListTree, t: "Manage syllabus", d: "Subjects, chapters, topics" },
          { href: "/admin/import/", icon: FileUp, t: "Bulk import", d: "Upload questions from CSV" },
          { href: "/admin/mocks/", icon: Timer, t: "Mocks & publishing", d: "Exam patterns, official mocks, site rebuild" },
        ].map(({ href, icon: Icon, t, d }) => (
          <Link key={href} href={href} className="rounded-2xl border border-line bg-surface p-4 hover:border-line-strong">
            <Icon className="h-5 w-5 text-primary dark:text-accent" />
            <p className="mt-3 font-medium">{t}</p>
            <p className="text-sm text-muted">{d}</p>
          </Link>
        ))}
      </div>
      <p className="mt-8 rounded-xl bg-warning-soft p-3 text-sm text-warning">
        Students see the question bank from a static copy that is regenerated on each deploy. After publishing new questions, use “Publish to students” on the Mocks &amp; publishing page.
      </p>
    </>
  );
}
