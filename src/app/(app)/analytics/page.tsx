import type { Metadata } from "next";
import { AlertTriangle, BarChart3, CheckCircle2, Clock3, Flame, MinusCircle, Target, TrendingUp, XCircle } from "lucide-react";
import { createPracticeSessionAction } from "@/actions/practice";
import { ActionForm } from "@/components/action-form";
import { AccuracyBarChart, AccuracyTrendChart, ActivityChart, ScoreProgressChart } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { requireStudent } from "@/lib/auth";
import {
  activitySeries,
  byChapter,
  byDifficulty,
  bySubject,
  chapterImprovement,
  currentStreak,
  detectWeaknesses,
  formatDuration,
  longestStreak,
  summarise,
  weeklyTrend,
} from "@/lib/analytics";
import { mistakeLabel } from "@/lib/exams";
import { createClient } from "@/lib/supabase/server";
import { loadDailyActivity, loadFirsts, loadRecent, loadRepeatedMistakes, loadStats, loadSubmittedMocks } from "@/lib/student-data";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const [rows, daily, mocks, { data: mistakes }, firsts, recent, repeated] = await Promise.all([
    loadStats(supabase, user.id),
    loadDailyActivity(supabase, user.id, 120),
    loadSubmittedMocks(supabase, user.id, 30),
    supabase.from("mistake_book").select("category, retry_correct, revised").eq("user_id", user.id).limit(5000),
    loadFirsts(supabase, user.id),
    loadRecent(supabase, user.id, 250),
    loadRepeatedMistakes(supabase, user.id),
  ]);

  if (!rows.some((r) => r.attempted || r.unattempted) && !mocks.length) {
    return (
      <>
        <PageHeader eyebrow="Analytics" title="Your performance" />
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No data to analyse yet"
          description="Every chart here is built from your own attempts. Solve a few questions or finish a mock and come back."
          action={<><LinkButton href="/practice">Start practising</LinkButton><LinkButton href="/mocks" variant="secondary">Take a mock</LinkButton></>}
        />
      </>
    );
  }

  const s = summarise(rows);
  const subjects = bySubject(rows);
  const chapters = byChapter(rows);
  const difficulty = byDifficulty(rows);
  const trend = weeklyTrend(daily);
  const activity = activitySeries(daily, 14);
  const activeDays = daily.filter((d) => d.attempted > 0).map((d) => d.day);
  const weak = detectWeaknesses(rows, repeated, recent);
  const improvement = chapterImprovement(rows, firsts, recent);
  const mockSeries = [...mocks]
    .reverse()
    .map((m) => ({ label: formatDate(m.submitted_at, { day: "numeric", month: "short" }), percent: m.max_score ? Math.round((Number(m.score) / Number(m.max_score)) * 1000) / 10 : 0, title: m.mock_tests?.title }));
  const last30 = activitySeries(daily, 30);
  const activeIn30 = last30.filter((d) => d.attempted > 0).length;

  const mistakeCounts = new Map<string, number>();
  for (const m of mistakes ?? []) mistakeCounts.set(m.category ?? "unclassified", (mistakeCounts.get(m.category ?? "unclassified") ?? 0) + 1);
  const fixed = (mistakes ?? []).filter((m) => m.retry_correct).length;

  // First vs latest mock of the same exam & kind
  const comparable = (() => {
    const groups = new Map<string, typeof mocks>();
    for (const m of mocks) {
      const k = `${m.mock_tests?.exam}-${m.mock_tests?.kind}`;
      groups.set(k, [...(groups.get(k) ?? []), m]);
    }
    for (const list of groups.values()) {
      if (list.length >= 2) {
        const latest = list[0];
        const first = list[list.length - 1];
        const fa = first.correct! + first.incorrect! ? Math.round((first.correct! / (first.correct! + first.incorrect!)) * 100) : 0;
        const la = latest.correct! + latest.incorrect! ? Math.round((latest.correct! / (latest.correct! + latest.incorrect!)) * 100) : 0;
        return { kind: latest.mock_tests?.kind, first: fa, latest: la, n: list.length };
      }
    }
    return null;
  })();

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Analytics" title="Your performance" description="Private to you. Every value is calculated from your own attempt records — practice, revision and mocks." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Attempted" value={s.attempted} icon={<Target className="h-4 w-4" />} />
        <StatCard label="Accuracy" value={`${s.accuracy}%`} icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Correct" value={s.correct} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Incorrect" value={s.incorrect} icon={<XCircle className="h-4 w-4" />} tone="danger" />
        <StatCard label="Unattempted (mocks)" value={s.unattempted} icon={<MinusCircle className="h-4 w-4" />} tone="neutral" />
        <StatCard label="Avg time / question" value={formatDuration(s.avgTime)} icon={<Clock3 className="h-4 w-4" />} tone="blue" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>Performance over time</CardTitle><CardDescription>Weekly accuracy</CardDescription></div></CardHeader>
          <CardContent>{trend.length > 1 ? <AccuracyTrendChart data={trend} /> : <p className="py-16 text-center text-sm text-muted">Needs at least two weeks of practice.</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Mock test score progression</CardTitle><CardDescription>Score as % of maximum</CardDescription></div></CardHeader>
          <CardContent>{mockSeries.length > 1 ? <ScoreProgressChart data={mockSeries} /> : <p className="py-16 text-center text-sm text-muted">{mockSeries.length ? "One mock so far — take another to see a trend." : "No mocks yet."}</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Subject comparison</CardTitle><CardDescription>Accuracy by subject</CardDescription></div></CardHeader>
          <CardContent>{subjects.length ? <AccuracyBarChart data={subjects} /> : <p className="text-sm text-muted">No data.</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Difficulty distribution</CardTitle><CardDescription>Accuracy by difficulty</CardDescription></div></CardHeader>
          <CardContent>
            {difficulty.length ? <AccuracyBarChart data={difficulty} /> : <p className="text-sm text-muted">No data.</p>}
            <div className="mt-2 flex justify-center gap-4 text-xs text-muted">
              {difficulty.map((d) => <span key={d.key}>{d.label}: {d.attempted} attempted</span>)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div><CardTitle>Practice consistency</CardTitle><CardDescription>Questions per day, last 14 days</CardDescription></div>
          <div className="flex gap-2">
            <Badge tone="warning"><Flame className="h-3 w-3" /> {currentStreak(activeDays)}-day streak</Badge>
            <Badge>Best {longestStreak(activeDays)} days (4 months)</Badge>
            <Badge>{activeIn30}/30 active days</Badge>
          </div>
        </CardHeader>
        <CardContent><ActivityChart data={activity} /></CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><div><CardTitle>Weak chapters & what to do</CardTitle><CardDescription>Low accuracy, repeated mistakes, slow solving or recent misses (min. 3 attempts)</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            {weak.length ? weak.slice(0, 6).map((w) => (
              <div key={w.chapterId} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <p className="font-medium">{w.chapter}</p>
                  <span className="text-xs text-muted">{w.subject} · {w.attempted} attempts</span>
                  <span className="ml-auto font-mono text-sm tabular">{w.accuracy}%</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">{w.reasons.map((r) => <Badge key={r} tone="warning">{r}</Badge>)}</div>
                <p className="mt-3 text-sm text-muted">{w.suggestion}</p>
                <ActionForm action={createPracticeSessionAction} submitLabel="Start this session" size="sm" variant="soft" pendingLabel="Preparing…" className="mt-3">
                  <input type="hidden" name="exam" value={profile.target_exam!} />
                  <input type="hidden" name="chapterId" value={w.chapterId} />
                  <input type="hidden" name="difficulty" value={w.accuracy < 40 ? "easy" : "all"} />
                  <input type="hidden" name="count" value={w.accuracy < 40 ? "15" : "10"} />
                  <input type="hidden" name="mode" value={w.reasons.some((r) => r.startsWith("Slow")) ? "test" : "practice"} />
                  <input type="hidden" name="title" value={`Focus: ${w.chapter}`} />
                </ActionForm>
              </div>
            )) : <p className="text-sm text-muted">No weak chapters detected. Chapters need at least 3 attempts to be assessed.</p>}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><div><CardTitle>Improvement</CardTitle><CardDescription>First 5 vs latest 5 answers in the same chapter</CardDescription></div></CardHeader>
            <CardContent className="space-y-3">
              {comparable ? (
                <div className="rounded-xl bg-surface-2 p-3 text-sm">
                  <p className="text-xs text-muted">Mocks ({comparable.kind}, {comparable.n} taken)</p>
                  <p className="mt-1">First attempt accuracy <b>{comparable.first}%</b> → latest <b>{comparable.latest}%</b> <span className={comparable.latest >= comparable.first ? "text-success" : "text-danger"}>({comparable.latest - comparable.first >= 0 ? "+" : ""}{comparable.latest - comparable.first} pts)</span></p>
                </div>
              ) : null}
              {improvement.length ? improvement.slice(0, 5).map((c) => (
                <div key={c.chapter} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{c.chapter}</span>
                  <span className="shrink-0 font-mono text-xs tabular">
                    {c.first}% → {c.latest}% <span className={c.change >= 0 ? "text-success" : "text-danger"}>{c.change >= 0 ? "+" : ""}{c.change}</span>
                  </span>
                </div>
              )) : <p className="text-sm text-muted">Needs at least 10 answers in a chapter to compare fairly.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><div><CardTitle>Why mistakes happen</CardTitle><CardDescription>From your own classifications</CardDescription></div></CardHeader>
            <CardContent>
              {mistakes?.length ? (
                <>
                  <ul className="space-y-2">
                    {[...mistakeCounts].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                      <li key={k}>
                        <div className="flex justify-between text-sm"><span>{mistakeLabel(k === "unclassified" ? null : k)}</span><span className="font-mono text-xs">{v}</span></div>
                        <Progress className="mt-1" value={(v / mistakes.length) * 100} />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted">{fixed} of {mistakes.length} mistakes answered correctly on retry.</p>
                </>
              ) : <p className="text-sm text-muted">No mistakes recorded yet.</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader><div><CardTitle>Chapter-wise accuracy</CardTitle><CardDescription>All chapters you have attempted</CardDescription></div></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line"><th className="py-2 font-medium">Chapter</th><th className="py-2 font-medium">Attempted</th><th className="py-2 font-medium">Correct</th><th className="py-2 font-medium">Avg time</th><th className="w-1/3 py-2 font-medium">Accuracy</th></tr>
              </thead>
              <tbody>
                {chapters.map((c) => (
                  <tr key={c.key} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5">{c.label}</td>
                    <td className="tabular">{c.attempted}</td>
                    <td className="tabular">{c.correct}</td>
                    <td className="tabular">{formatDuration(c.avgTime)}</td>
                    <td><div className="flex items-center gap-2"><Progress value={c.accuracy} tone={c.accuracy >= 70 ? "success" : c.accuracy >= 45 ? "warning" : "danger"} /><span className="w-12 text-right font-mono text-xs tabular">{c.accuracy}%</span></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
