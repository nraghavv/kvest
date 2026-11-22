import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock3, FileText, ListChecks, PlayCircle } from "lucide-react";
import { startMockAction } from "@/actions/mocks";
import { ActionForm } from "@/components/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { examLabel, qtypeLabel } from "@/lib/exams";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import type { MarkingScheme } from "@/lib/types";

export const metadata: Metadata = { title: "Mock test" };

export default async function MockDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStudent();
  const supabase = await createClient();
  const { data: mock } = await supabase.from("mock_tests").select("*, exam_templates(instructions)").eq("id", id).maybeSingle();
  if (!mock) notFound();
  const [{ data: qs }, { data: attempts }] = await Promise.all([
    supabase.from("mock_test_questions").select("section, questions(qtype)").eq("mock_test_id", id),
    supabase.from("mock_attempts").select("id, status, score, max_score, submitted_at, deadline_at").eq("user_id", user.id).eq("mock_test_id", id).order("started_at", { ascending: false }),
  ]);
  const rows = (qs ?? []) as unknown as { section: string; questions: { qtype: string } | null }[];
  const bySection = new Map<string, number>();
  const byType = new Map<string, number>();
  for (const r of rows) {
    bySection.set(r.section || "Questions", (bySection.get(r.section || "Questions") ?? 0) + 1);
    if (r.questions) byType.set(r.questions.qtype, (byType.get(r.questions.qtype) ?? 0) + 1);
  }
  const marking = mock.marking as MarkingScheme;
  const open = attempts?.find((a) => a.status === "in_progress");
  const instructions = (mock.exam_templates as { instructions: string | null } | null)?.instructions;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/mocks" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Mock tests</Link>
      <Card>
        <CardContent className="space-y-6 p-6">
          <div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="primary">{examLabel(mock.exam)}</Badge>
              <Badge className="capitalize">{mock.kind}</Badge>
              {mock.owner_id ? <Badge>Personal</Badge> : null}
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">{mock.title}</h1>
            {mock.description ? <p className="mt-1 text-sm text-muted">{mock.description}</p> : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Info icon={<FileText className="h-4 w-4" />} label="Questions" value={rows.length} />
            <Info icon={<Clock3 className="h-4 w-4" />} label="Duration" value={`${mock.duration_minutes} min`} />
            <Info icon={<ListChecks className="h-4 w-4" />} label="Sections" value={bySection.size} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-semibold">Sections</p>
              <ul className="space-y-1 text-sm text-muted">
                {[...bySection].map(([s, n]) => <li key={s} className="flex justify-between"><span>{s}</span><span className="tabular">{n}</span></li>)}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Marking scheme</p>
              <ul className="space-y-1 text-sm text-muted">
                {[...byType.keys()].map((t) => {
                  const r = marking[t as keyof MarkingScheme];
                  return (
                    <li key={t} className="flex justify-between gap-2">
                      <span>{qtypeLabel(t)}</span>
                      <span className="font-mono text-xs">+{r?.correct} / {r?.wrong}{t === "multiple" && r?.partial ? ` · +${r.partial} partial` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          <div className="rounded-xl bg-surface-2 p-4 text-sm text-muted">
            <p className="mb-1 font-medium text-fg">Before you start</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>The timer runs on the server and continues even if you close the tab.</li>
              <li>Your answers autosave. If your connection drops, they are kept on this device and synced when you&apos;re back online.</li>
              <li>The test submits automatically when time runs out.</li>
              {instructions ? <li>{instructions}</li> : null}
            </ul>
          </div>
          {rows.length ? (
            <ActionForm action={startMockAction} size="lg" submitLabel={<><PlayCircle className="h-5 w-5" /> {open ? "Resume test" : "Start test"}</>} pendingLabel="Starting…">
              <input type="hidden" name="mockTestId" value={mock.id} />
            </ActionForm>
          ) : (
            <p className="text-sm text-danger">This mock has no questions.</p>
          )}
        </CardContent>
      </Card>
      {attempts?.filter((a) => a.status === "submitted").length ? (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold">Your previous attempts</p>
          <ul className="space-y-2">
            {attempts.filter((a) => a.status === "submitted").map((a) => (
              <li key={a.id}>
                <Link href={`/mocks/result/${a.id}`} className="flex justify-between rounded-xl border border-line bg-surface p-3 text-sm hover:border-line-strong">
                  <span>{formatDateTime(a.submitted_at)}</span>
                  <span className="font-mono tabular">{a.score}/{a.max_score}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</p>
      <p className="mt-1 text-lg font-semibold tabular">{value}</p>
    </div>
  );
}
