"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen, CalendarClock, CalendarDays, CheckCircle2, Flame, NotebookPen, PenLine, PlayCircle, Plus, Sparkles, Target, Timer, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, Progress } from "@/components/ui/misc";
import { WavyProgress, WavyRing } from "@/components/ui/wave";
import { GOAL_OPTIONS, getDailyGoal, setDailyGoal } from "@/lib/goal";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { api } from "@/lib/api";
import { currentStreak, detectWeaknesses, istDay, summarise } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { examLabel } from "@/lib/exams";
import { getOverview } from "@/lib/overview";
import { useStart } from "@/lib/start";
import { useAsync } from "@/lib/use-async";
import { formatDateTime } from "@/lib/utils";
import type { ExamCode } from "@/lib/types";
import { HeroSheen, ThemeMascot, ThemeTagline } from "@/components/theme-art";

function greeting() {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Dashboard() {
  const { profile } = useAuth();
  const params = useSearchParams();
  const { data: o, error, loading, reload } = useAsync(() => getOverview(), []);
  const { pending, error: startError, start } = useStart();
  const [goal, setGoal] = useState(30);
  useEffect(() => setGoal(getDailyGoal()), []);
  if (loading && !o) return <PageSkeleton />;
  if (error || !o || !profile) return <ErrorBox message={error ?? "Could not load your dashboard."} retry={reload} />;
  const exam = profile.target_exam as ExamCode;

  const stats = summarise(o.stats);
  const streak = currentStreak(o.daily.filter((d) => d.attempted > 0).map((d) => d.day));
  const weak = detectWeaknesses(o.stats, o.repeated, o.trends).slice(0, 3);
  const recent = o.recent.slice(0, 6);
  const isNew = stats.attempted === 0 && o.mockCount === 0;
  const today = o.daily.find((d) => d.day === istDay(new Date()));
  const daysLeft = profile.target_exam_date ? Math.ceil((new Date(profile.target_exam_date).getTime() - Date.now()) / 86400000) : null;
  const practise = (key: string, a: Parameters<typeof api.createPracticeSession>[0]) =>
    start(key, async () => `/practice/session/?id=${await api.createPracticeSession(a)}`);

  const goalDone = today?.attempted ?? 0;
  const goalPct = Math.min(100, Math.round((goalDone / goal) * 100));
  const todayCorrect = today?.correct ?? 0;
  const weeks = daysLeft !== null && daysLeft >= 0 ? Math.round(daysLeft / 7) : null;
  const dateLabel = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).toUpperCase();
  const first = profile.display_name.split(" ")[0];
  const title = isNew ? `Welcome, ${first}` : goalPct >= 100 ? `Goal smashed, ${first}` : goalDone ? `Keep it rolling, ${first}` : `${greeting()}, ${first}`;

  return (
    <div className="space-y-5">
      {params.get("passwordUpdated") ? <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">Your password was updated.</p> : null}
      {startError ? <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{startError}</p> : null}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="label text-inf-300">{dateLabel} · {examLabel(exam)}</p>
          <h1 className="h1 mt-1.5">{title}</h1>
          <ThemeTagline />
        </div>
        <ThemeMascot className="-mb-3 hidden shrink-0 sm:block" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Countdown + today's goal */}
        <section className="relative flex items-center overflow-hidden rounded-[32px] hero bg-gradient-to-br from-[var(--hero-1)] via-[var(--hero-2)] to-[var(--hero-3)] p-6 sm:p-8">
          <HeroSheen />
          <div className="halftone pointer-events-none absolute -right-8 -top-8 h-44 w-44 text-navy-400/25 [mask-image:radial-gradient(circle,black,transparent_70%)]" />
          <div className="relative flex w-full flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
            <WavyRing value={goalPct} size={176} track="var(--hero-track)">
              <div className="num text-[44px] font-extrabold leading-none text-white">{goalPct}<span className="text-xl">%</span></div>
              <div className="mt-1 text-[11px] font-semibold text-navy-200">of today&apos;s goal</div>
            </WavyRing>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="label text-navy-200">{examLabel(exam)} countdown</p>
              {weeks !== null ? (
                <h2 className="mt-2 font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.02em] text-white sm:text-[34px]">
                  {daysLeft! <= 14 ? `${daysLeft} day${daysLeft === 1 ? "" : "s"}` : `About ${weeks} weeks`} to {examLabel(exam)}
                </h2>
              ) : (
                <h2 className="mt-2 font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.02em] text-white">Set your exam date</h2>
              )}
              <p className="mt-2 text-[13px] text-navy-100/80">
                {goalDone}/{goal} questions today ·{" "}
                <label className="inline-flex items-center gap-1">
                  goal
                  <select
                    aria-label="Daily question goal"
                    value={goal}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setDailyGoal(v);
                      setGoal(v);
                    }}
                    className="cursor-pointer rounded-full bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-white outline-none hover:bg-white/15"
                  >
                    {GOAL_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                {weeks === null ? <> · <Link href="/settings/" className="font-semibold text-white underline underline-offset-4">Add date</Link></> : null}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                <span className="chip border-transparent bg-amber-300 px-3 py-1.5 text-[12px] font-bold text-ink-950"><Flame size={13} /> {streak} day streak</span>
                <span className="chip border-transparent bg-white/10 px-3 py-1.5 text-[12px] text-white"><Timer size={13} /> {o.mockCount} mock{o.mockCount === 1 ? "" : "s"}</span>
                <span className="chip border-transparent bg-white/10 px-3 py-1.5 text-[12px] text-white"><Target size={13} /> {stats.attempted ? `${stats.accuracy}% accuracy` : "No attempts yet"}</span>
              </div>
              <div className="mt-5">
                <div className="mb-1.5 flex justify-between text-[11px] font-semibold text-navy-200">
                  <span>Overall accuracy</span>
                  <span className="num">{stats.correct}/{stats.attempted} correct</span>
                </div>
                <WavyProgress value={stats.attempted ? stats.accuracy : 0} color="var(--hero-wave)" track="var(--hero-track)" />
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          {o.openMocks.length ? (
            o.openMocks.map((m) => (
              <Link key={m.id} href={`/exam/?id=${m.id}`} className="card-hi flex items-center gap-4 p-5 transition hover:bg-ink-700">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-inf/20 text-inf-300"><PlayCircle size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="label block text-inf-300">Right now</span>
                  <span className="block truncate font-semibold text-white">Resume {m.title}</span>
                  <span className="text-xs text-muted">ends {formatDateTime(m.deadline)}</span>
                </span>
              </Link>
            ))
          ) : (
            <div className="card-hi flex items-center gap-4 p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-navy-400/15 text-navy-300"><CalendarDays size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="label block text-navy-300">Right now</span>
                <span className="block font-semibold text-white">{goalPct >= 100 ? "Today's goal is done" : "Your day is open"}</span>
                <span className="text-xs text-muted">{goalPct >= 100 ? "Anything extra is a bonus." : `${goal - goalDone} questions to hit your goal.`}</span>
              </span>
              <LinkButton href="/practice/" size="sm">Practise</LinkButton>
            </div>
          )}

          <div className="card-hi p-5">
            <p className="label text-navy-300">Focus today</p>
            <div className="mt-2 flex items-end gap-2">
              <span className="num text-[46px] font-extrabold leading-none text-white">{goalDone}</span>
              <span className="pb-1.5 text-sm text-muted">question{goalDone === 1 ? "" : "s"} · {todayCorrect} correct</span>
            </div>
            <WavyProgress value={goalPct} className="mt-3" />
            <p className="mt-2 text-xs text-muted">{goalPct >= 100 ? "Goal reached." : `${goal - goalDone} left to your ${goal}-question goal`}</p>
          </div>

          <Link href="/mocks/" className="group rounded-[28px] bg-inf/15 p-5 transition hover:bg-inf/20">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="label text-inf-300">Mock test</p>
                <p className="mt-1 font-semibold text-white">Full mock · from past papers</p>
                <p className="mt-0.5 text-xs text-muted">Timed like the real exam, with a full breakdown after.</p>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-inf text-onfill transition-transform group-hover:translate-x-0.5"><ArrowRight size={18} /></span>
            </div>
          </Link>
        </div>
      </div>

      {isNew ? (
        <Card className="overflow-hidden">
          <div className="grid md:grid-cols-3">
            {[
              { icon: BookOpen, t: "Browse the question bank", d: "Find your way around subjects and chapters.", href: "/questions/", cta: "Open bank" },
              { icon: PenLine, t: "Do a 10-question warm-up", d: "Instant feedback with full solutions.", href: "/practice/", cta: "Start practice" },
              { icon: Timer, t: "Try the exam interface", d: "Take a short sample mock or today's challenge.", href: "/mocks/", cta: "See mocks" },
            ].map(({ icon: Icon, t, d, href, cta }, i) => (
              <div key={t} className={`p-5 ${i ? "border-t border-line md:border-l md:border-t-0" : ""}`}>
                <span className="font-mono text-xs text-subtle">Step {i + 1}</span>
                <Icon className="mt-3 h-5 w-5 text-inf-300" />
                <p className="mt-2 font-semibold">{t}</p>
                <p className="text-sm text-muted">{d}</p>
                <Link href={href} className="mt-3 inline-flex items-center gap-1 text-sm link-dots text-inf-300">{cta} <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-ink-700 text-navy-300"><CalendarDays className="h-4 w-4" /></span>
              Today&apos;s plan
            </CardTitle>
            <Link href="/analytics/" className="text-xs text-muted hover:text-fg">Why these?</Link>
          </CardHeader>
          <CardContent>
            <p className="label mb-3 flex items-center gap-1.5"><Sparkles className="h-3 w-3 text-inf-300" /> Suggestions · optional</p>
            <div className="flex flex-col items-start gap-2">
              {weak.map((w) => (
                <button
                  key={w.chapterId}
                  type="button"
                  disabled={pending !== null}
                  onClick={() => practise(w.chapterId, { exam, chapter: w.chapterId, difficulty: w.accuracy < 40 ? "easy" : null, count: w.accuracy < 40 ? 15 : 10, title: `Focus: ${w.chapter}` })}
                  className="flex max-w-full items-center gap-2 rounded-full bg-ink-800 py-2 pl-3 pr-4 text-left text-[13px] text-fg transition hover:bg-ink-700 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4 shrink-0 text-inf-300" />
                  <span className="truncate">
                    <span className="font-semibold text-white">{w.chapter}</span>
                    <span className="text-muted"> · {pending === w.chapterId ? "preparing…" : `${w.accuracy}% accuracy, ${w.accuracy < 40 ? "15 easy questions" : "10 questions"}`}</span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                disabled={pending !== null}
                onClick={() => practise("mixed", { exam, count: 10, pool: stats.attempted ? "unattempted" : "all", title: "Mixed practice" })}
                className="flex items-center gap-2 rounded-full bg-ink-800 py-2 pl-3 pr-4 text-[13px] transition hover:bg-ink-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4 text-inf-300" />
                <span className="font-semibold text-white">Mixed session</span>
                <span className="text-muted">· {pending === "mixed" ? "preparing…" : "10 new questions"}</span>
              </button>
            </div>
            {!weak.length ? (
              <p className="mt-4 text-xs text-muted">
                {stats.attempted < 3 ? "Attempt a few questions and Kvest will start suggesting chapters that need attention." : "No weak chapters right now. A mixed session or a mock keeps it that way."}
              </p>
            ) : null}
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
            ) : <p className="text-sm text-muted">Nothing flagged yet.</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <LinkButton href="/questions/" variant="secondary" size="sm"><BookOpen className="h-4 w-4" /> Question bank</LinkButton>
              <LinkButton href="/mistakes/" variant="secondary" size="sm"><NotebookPen className="h-4 w-4" /> Review mistakes</LinkButton>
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
                    <Link href={`/question/?id=${r.question_id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                      {r.is_correct ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-danger" />}
                      <span className="min-w-0 flex-1 truncate text-sm">{r.chapter}</span>
                      <Badge className="capitalize">{r.source}</Badge>
                      <span className="text-xs text-muted">{formatDateTime(r.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Nothing here yet" description="Your answered questions will appear here." className="py-8" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent mock results</CardTitle><Link href="/mocks/" className="text-xs text-muted hover:text-fg">All mocks</Link></CardHeader>
          <CardContent>
            {o.mocks.length ? (
              <ul className="space-y-2">
                {o.mocks.slice(0, 5).map((m) => {
                  const p = m.max ? Math.max(0, Math.round((m.score / m.max) * 100)) : 0;
                  return (
                    <li key={m.id}>
                      <Link href={`/mocks/result/?id=${m.id}`} className="block rounded-lg px-2 py-2 hover:bg-surface-2">
                        <div className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{m.title}</span><span className="font-mono text-xs tabular">{m.score}/{m.max}</span></div>
                        <Progress className="mt-1.5" value={p} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState icon={<Timer className="h-5 w-5" />} title="No mocks yet" description="Sit a sample mock to see how the exam interface works." action={<LinkButton href="/mocks/" size="sm">Browse mocks</LinkButton>} className="py-8" />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
