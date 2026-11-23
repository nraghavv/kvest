import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  NotebookPen,
  PenLine,
  Sparkles,
  Target,
  Timer,
  TrendingDown,
  XCircle,
} from "lucide-react";
import { createPracticeSessionAction } from "@/actions/practice";
import { ActionForm } from "@/components/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { requireStudent } from "@/lib/auth";
import { currentStreak, detectWeaknesses, istDay, summarise } from "@/lib/analytics";
import { examLabel } from "@/lib/exams";
import { createClient } from "@/lib/supabase/server";
import { loadDailyActivity, loadRecent, loadRepeatedMistakes, loadStats, loadSubmittedMocks } from "@/lib/student-data";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

function greeting() {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string; passwordUpdated?: string }> }) {
  const sp = await searchParams;
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const [statRows, daily, mocks, recentRows, repeated, { count: mockCount }] = await Promise.all([
    loadStats(supabase, user.id),
    loadDailyActivity(supabase, user.id, 60),
    loadSubmittedMocks(supabase, user.id, 5),
    loadRecent(supabase, user.id, 60),
    loadRepeatedMistakes(supabase, user.id),
    supabase.from("mock_attempts").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "submitted"),
  ]);
  const stats = summarise(statRows);
  const streak = currentStreak(daily.filter((d) => d.attempted > 0).map((d) => d.day));
  const weak = detectWeaknesses(statRows, repeated, recentRows).slice(0, 3);
  const recent = recentRows.slice(0, 6);
  const isNew = stats.attempted === 0 && (mockCount ?? 0) === 0;
  const today = daily.find((d) => d.day === istDay(new Date()));
  const daysLeft = profile.target_exam_date ? Math.ceil((new Date(profile.target_exam_date).getTime() - Date.now()) / 86400000) : null;

  return (
    <div className="space-y-6">
      {sp.passwordUpdated ? <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">Your password was updated.</p> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">{examLabel(profile.target_exam)}{daysLeft !== null && daysLeft >= 0 ? ` · ${daysLeft} days to go` : ""}</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight">{greeting()}, {profile.display_name.split(" ")[0]} 👋</h1>
          <p className="text-sm text-muted">{isNew ? "Let's set up your first session." : today?.attempted ? `${today.attempted} question${today.attempted === 1 ? "" : "s"} solved today. Keep going.` : "No questions yet today — a short session keeps the streak alive."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/practice" variant="secondary"><PenLine className="h-4 w-4" /> Continue practising</LinkButton>
          <LinkButton href="/mocks"><Timer className="h-4 w-4" /> Start a mock</LinkButton>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Questions attempted" value={stats.attempted} hint={stats.unattempted ? `${stats.unattempted} skipped in mocks` : undefined} icon={<Target className="h-4 w-4" />} />
        <StatCard label="Overall accuracy" value={stats.attempted ? `${stats.accuracy}%` : "—"} hint={stats.attempted ? `${stats.correct} correct · ${stats.incorrect} wrong` : "Attempt a question to start"} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Mock tests completed" value={mockCount ?? 0} icon={<Timer className="h-4 w-4" />} tone="blue" />
        <StatCard label="Practice streak" value={`${streak} day${streak === 1 ? "" : "s"}`} hint={streak ? "Practise today to extend it" : "Solve one question to begin"} icon={<Flame className="h-4 w-4" />} tone="warning" />
      </div>

      {isNew ? (
        <Card className="overflow-hidden">
          <div className="grid gap-0 md:grid-cols-3">
            {[
              { icon: BookOpen, t: "Browse the question bank", d: "Find your way around subjects and chapters.", href: "/questions", cta: "Open bank" },
              { icon: PenLine, t: "Do a 10-question warm-up", d: "Instant feedback with full solutions.", href: "/practice", cta: "Start practice" },
              { icon: Timer, t: "Try the exam interface", d: "Take a short sample mock or today's challenge.", href: "/mocks", cta: "See mocks" },
            ].map(({ icon: Icon, t, d, href, cta }, i) => (
              <div key={t} className={`p-5 ${i ? "border-t border-line md:border-l md:border-t-0" : ""}`}>
                <span className="font-mono text-xs text-subtle">Step {i + 1}</span>
                <Icon className="mt-3 h-5 w-5 text-primary dark:text-accent" />
                <p className="mt-2 font-semibold">{t}</p>
                <p className="text-sm text-muted">{d}</p>
                <Link href={href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline dark:text-accent">{cta} <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary dark:text-accent" /> Recommended for you</CardTitle>
            <Link href="/analytics" className="text-xs text-muted hover:text-fg">Why?</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {weak.length ? (
              weak.map((w) => (
                <div key={w.chapterId} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning"><TrendingDown className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Focus on {w.chapter}</p>
                    <p className="text-xs text-muted">{w.suggestion}</p>
                  </div>
                  <ActionForm action={createPracticeSessionAction} submitLabel="Practise" size="sm" pendingLabel="…">
                    <input type="hidden" name="exam" value={profile.target_exam!} />
                    <input type="hidden" name="chapterId" value={w.chapterId} />
                    <input type="hidden" name="difficulty" value={w.accuracy < 40 ? "easy" : "all"} />
                    <input type="hidden" name="count" value={w.accuracy < 40 ? "15" : "10"} />
                    <input type="hidden" name="title" value={`Focus: ${w.chapter}`} />
                  </ActionForm>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">
                {stats.attempted < 3
                  ? "Attempt a few questions and Kvest will start spotting chapters that need attention."
                  : "No weak chapters detected right now. Try a mixed session or a mock to keep it that way."}
                <div className="mt-3">
                  <ActionForm action={createPracticeSessionAction} submitLabel={<>Start a mixed 10-question session <ArrowRight className="h-4 w-4" /></>} size="sm" pendingLabel="Preparing…">
                    <input type="hidden" name="exam" value={profile.target_exam!} />
                    <input type="hidden" name="pool" value={stats.attempted ? "unattempted" : "all"} />
                    <input type="hidden" name="count" value="10" />
                    <input type="hidden" name="title" value="Mixed practice" />
                  </ActionForm>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Weakest chapters</CardTitle></CardHeader>
          <CardContent>
            {weak.length ? (
              <ul className="space-y-3">
                {weak.map((w) => (
                  <li key={w.chapterId}>
                    <div className="flex justify-between text-sm"><span className="truncate">{w.chapter} <span className="text-xs text-muted">· {w.subject}</span></span><span className="font-mono text-xs tabular text-muted">{w.accuracy}%</span></div>
                    <Progress className="mt-1.5" value={w.accuracy} tone={w.accuracy < 40 ? "danger" : "warning"} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing flagged yet.</p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <LinkButton href="/questions" variant="secondary" size="sm"><BookOpen className="h-4 w-4" /> Question bank</LinkButton>
              <LinkButton href="/mistakes" variant="secondary" size="sm"><NotebookPen className="h-4 w-4" /> Review mistakes</LinkButton>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            {recent.length ? (
              <ul className="space-y-2">
                {recent.map((r, i) => (
                  <li key={r.question_id + i}>
                    <Link href={`/questions/${r.question_id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                      {r.is_correct ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-danger" />}
                      <span className="min-w-0 flex-1 truncate text-sm">{r.chapter}</span>
                      <Badge className="capitalize">{r.source}</Badge>
                      <span className="text-xs text-muted">{formatDateTime(r.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Nothing here yet" description="Your answered questions will appear here." className="py-8" />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent mock results</CardTitle><Link href="/mocks" className="text-xs text-muted hover:text-fg">All mocks</Link></CardHeader>
          <CardContent>
            {mocks.length ? (
              <ul className="space-y-2">
                {mocks.map((m) => {
                  const p = m.max_score ? Math.max(0, Math.round((Number(m.score) / Number(m.max_score)) * 100)) : 0;
                  return (
                    <li key={m.id}>
                      <Link href={`/mocks/result/${m.id}`} className="block rounded-lg px-2 py-2 hover:bg-surface-2">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate">{m.mock_tests?.title}</span>
                          <span className="font-mono text-xs tabular">{m.score}/{m.max_score}</span>
                        </div>
                        <Progress className="mt-1.5" value={p} tone="primary" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={<Timer className="h-5 w-5" />} title="No mocks yet" description="Sit a sample mock to see how the exam interface works." action={<LinkButton href="/mocks" size="sm">Browse mocks</LinkButton>} className="py-8" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
