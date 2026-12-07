"use client";

import Link from "next/link";
import { FileUp, KeyRound, ListTree, PenSquare, Timer } from "lucide-react";
import { useState } from "react";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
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
          { href: "/admin/mocks/", icon: Timer, t: "Mocks & publishing", d: "Build mocks from PYQs, publish, rebuild site" },
        ].map(({ href, icon: Icon, t, d }) => (
          <Link key={href} href={href} className="rounded-2xl border border-line bg-surface p-4 hover:border-line-strong">
            <Icon className="h-5 w-5 text-inf-300" />
            <p className="mt-3 font-medium">{t}</p>
            <p className="text-sm text-muted">{d}</p>
          </Link>
        ))}
      </div>
      <ResetPassword />
      <p className="mt-8 rounded-xl bg-warning-soft p-3 text-sm text-warning">
        Students see the question bank from a static copy that is regenerated on each deploy. After publishing new questions, use “Rebuild site now” on the Mocks &amp; publishing page.
      </p>
    </>
  );
}

/** Students have no email, so a forgotten password is reset here by an admin. */
function ResetPassword() {
  const [done, setDone] = useState<string | null>(null);
  return (
    <section className="card mt-8 p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-ink-700 text-navy-300"><KeyRound className="h-4 w-4" /></span>
        <div>
          <h2 className="h2">Reset a student&apos;s password</h2>
          <p className="text-sm text-muted">For students who forgot theirs. Give them the new password and ask them to change it in Settings.</p>
        </div>
      </div>
      {done ? <p className="mb-4 rounded-2xl bg-success-soft px-4 py-2.5 text-sm text-success">{done}</p> : null}
      <SubmitForm
        onSubmit={async (fd) => {
          setDone(null);
          const { data, error } = await sb().rpc("admin_reset_password", {
            p_username: String(fd.get("username") ?? ""),
            p_password: String(fd.get("password") ?? ""),
          });
          if (error) throw new Error(error.message);
          setDone(String(data));
        }}
        submitLabel="Reset password"
        pendingLabel="Resetting…"
        buttonClassName="mt-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Student's username or email" htmlFor="reset-username">
            <Input id="reset-username" name="username" autoCapitalize="none" spellCheck={false} required autoComplete="off" />
          </Field>
          <Field label="New password" htmlFor="reset-password" hint="At least 8 characters.">
            <Input id="reset-password" name="password" required minLength={8} autoComplete="off" />
          </Field>
        </div>
      </SubmitForm>
    </section>
  );
}
