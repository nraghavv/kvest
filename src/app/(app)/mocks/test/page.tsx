"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock3, FileText, ListChecks, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { loadIndex, loadSyllabus } from "@/lib/content";
import { examFamily, examLabel, qtypeLabel } from "@/lib/exams";
import { useStart } from "@/lib/start";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";
import type { MarkingScheme } from "@/lib/types";

function MockDetail() {
  const id = useSearchParams().get("id") ?? "";
  const { session } = useAuth();
  const { data, error, loading } = useAsync(async () => {
    const { data: mock } = await sb().from("mock_tests").select("*").eq("id", id).maybeSingle();
    if (!mock) throw new Error("Mock test not found.");
    const [{ data: qs }, { data: attempts }, syl, index] = await Promise.all([
      sb().from("mock_test_questions").select("question_id, section").eq("mock_test_id", id),
      sb().from("mock_attempts").select("id, status, score, max_score, submitted_at").eq("user_id", session!.user.id).eq("mock_test_id", id).order("started_at", { ascending: false }).limit(10),
      loadSyllabus(),
      loadIndex(examFamily(mock.exam)),
    ]);
    const types = new Map(index.map((e) => [e.id, e.qtype]));
    return { mock, qs: qs ?? [], attempts: attempts ?? [], types, instructions: syl.templates.find((t) => t.id === mock.template_id)?.instructions ?? null };
  }, [id]);
  const { pending, error: startError, start } = useStart();
  if (loading && !data) return <PageSkeleton />;
  if (error || !data) return <ErrorBox message={error ?? "Mock test not found."} />;
  const { mock, qs, attempts, types, instructions } = data;
  const bySection = new Map<string, number>();
  const byType = new Map<string, number>();
  for (const r of qs) {
    bySection.set(r.section || "Questions", (bySection.get(r.section || "Questions") ?? 0) + 1);
    const t = types.get(r.question_id);
    if (t) byType.set(t, (byType.get(t) ?? 0) + 1);
  }
  const marking = mock.marking as MarkingScheme;
  const open = attempts.find((a) => a.status === "in_progress");
  const done = attempts.filter((a) => a.status === "submitted");

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/mocks/" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Mock tests</Link>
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
            <Info icon={<FileText className="h-4 w-4" />} label="Questions" value={qs.length} />
            <Info icon={<Clock3 className="h-4 w-4" />} label="Duration" value={`${mock.duration_minutes} min`} />
            <Info icon={<ListChecks className="h-4 w-4" />} label="Sections" value={bySection.size} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-semibold">Sections</p>
              <ul className="space-y-1 text-sm text-muted">{[...bySection].map(([s, n]) => <li key={s} className="flex justify-between"><span>{s}</span><span className="tabular">{n}</span></li>)}</ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Marking scheme</p>
              <ul className="space-y-1 text-sm text-muted">
                {[...byType.keys()].map((t) => {
                  const r = marking[t as keyof MarkingScheme];
                  return <li key={t} className="flex justify-between gap-2"><span>{qtypeLabel(t)}</span><span className="font-mono text-xs">+{r?.correct} / {r?.wrong}{t === "multiple" && r?.partial ? ` · +${r.partial} partial` : ""}</span></li>;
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
          {startError ? <p className="text-sm text-danger">{startError}</p> : null}
          <Button size="lg" disabled={pending !== null || !qs.length} onClick={() => start("go", async () => `/exam/?id=${await api.startMock(id)}`)}>
            <PlayCircle className="h-5 w-5" /> {pending ? "Starting…" : open ? "Resume test" : "Start test"}
          </Button>
        </CardContent>
      </Card>
      {done.length ? (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold">Your previous attempts</p>
          <ul className="space-y-2">
            {done.map((a) => (
              <li key={a.id}>
                <Link href={`/mocks/result/?id=${a.id}`} className="flex justify-between rounded-xl border border-line bg-surface p-3 text-sm hover:border-line-strong">
                  <span>{formatDateTime(a.submitted_at)}</span><span className="font-mono tabular">{a.score}/{a.max_score}</span>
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

export default function MockDetailPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MockDetail />
    </Suspense>
  );
}
