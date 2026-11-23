import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Filter,
  Flag,
  Layers3,
  LineChart,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LinkButton } from "@/components/ui/button";

// Fully static: served from the CDN with no server work per visit.
export const dynamic = "force-static";

export default function LandingPage() {
  const user = null as null | { id: string };
  return (
    <div className="relative overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
            <a href="#bank" className="hover:text-fg">Question bank</a>
            <a href="#mocks" className="hover:text-fg">Mock tests</a>
            <a href="#analytics" className="hover:text-fg">Analytics</a>
            <a href="#how" className="hover:text-fg">How it works</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <LinkButton href="/dashboard" size="sm">Open dashboard</LinkButton>
            ) : (
              <>
                <LinkButton href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">Log in</LinkButton>
                <LinkButton href="/signup" size="sm">Start free</LinkButton>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
        <div className="pointer-events-none absolute left-1/2 top-[-160px] h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" /> Free · JEE Main · JEE Advanced · NEET
            </span>
            <h1 className="mt-6 text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-6xl">
              Your preparation.
              <br />
              Your pace.
              <br />
              Your{" "}
              <span className="relative whitespace-nowrap text-primary dark:text-accent">
                progress.
                <svg viewBox="0 0 220 12" className="absolute -bottom-2 left-0 w-full" aria-hidden>
                  <path d="M2 9C50 3 140 2 218 7" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".55" />
                </svg>
              </span>
            </h1>
            <p className="mt-7 max-w-lg text-[17px] leading-relaxed text-muted">
              Kvest is a free, student-first platform for JEE and NEET. Practise from a curated question bank, sit
              realistic mock tests, and see exactly where you go wrong — privately, for you alone.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LinkButton href={user ? "/dashboard" : "/signup"} size="lg">
                {user ? "Continue preparing" : "Create your free account"} <ArrowRight className="h-4 w-4" />
              </LinkButton>
              <LinkButton href="#how" variant="outline" size="lg">See how it works</LinkButton>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              {["No paid plans", "No leaderboards", "Your data stays yours"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-success" />{t}</li>
              ))}
            </ul>
          </div>
          <HeroPreview />
        </div>
      </section>

      {/* INTRO */}
      <section className="border-y border-line bg-surface/50">
        <div className="mx-auto grid max-w-6xl gap-px overflow-hidden px-5 py-14 md:grid-cols-3 md:gap-10">
          {[
            { icon: Target, t: "Practice with intent", d: "Configure sessions by exam, chapter, topic, difficulty and type — or let Kvest pick from your weak spots." },
            { icon: Timer, t: "Exam-day rehearsal", d: "Timed mocks with a real question palette, mark-for-review and server-checked submission." },
            { icon: LineChart, t: "Honest feedback", d: "Every chart is built from your own attempts. No invented numbers, no comparisons with others." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="py-4 md:py-0">
              <Icon className="h-5 w-5 text-primary dark:text-accent" />
              <h3 className="mt-3 font-semibold tracking-tight">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* BANK */}
      <Feature
        id="bank"
        eyebrow="01 · Curated question bank"
        title="A structured bank, not a pile of PDFs."
        body="Questions are organised by exam, subject, chapter and topic, written with proper maths rendering, and reviewed before they are published. Filter by difficulty and type, bookmark what matters and see your previous attempts on every question."
        points={[
          { icon: Layers3, t: "Subject → chapter → topic hierarchy" },
          { icon: Filter, t: "Search and filter by exam, difficulty and question type" },
          { icon: BookOpenCheck, t: "Single-correct, multiple-correct and numerical questions" },
          { icon: ShieldCheck, t: "Curated by moderators — students can't publish to the bank" },
        ]}
        visual={<BankVisual />}
      />

      {/* MOCKS */}
      <Feature
        id="mocks"
        flip
        eyebrow="02 · Mock examinations"
        title="Mocks that feel like the real hall."
        body="Full-length, subject-wise, chapter-wise, custom and a daily challenge. Exam patterns are templates in the database, so they can follow official changes. Your answers autosave, survive refreshes and network drops, and the server keeps the clock."
        points={[
          { icon: Clock3, t: "Server-validated timer with automatic submission" },
          { icon: Flag, t: "Question palette, mark for review, clear response" },
          { icon: RotateCcw, t: "Resume an unfinished test exactly where you left it" },
          { icon: BarChart3, t: "Subject- and chapter-wise breakdown after every mock" },
        ]}
        visual={<PaletteVisual />}
      />

      {/* ANALYTICS */}
      <Feature
        id="analytics"
        eyebrow="03 · Personal analytics"
        title="Know your weak chapters before the exam does."
        body="Accuracy by subject, chapter and difficulty. Time per question. Weekly trends and mock score progression. Kvest flags chapters with low accuracy, repeated wrong answers or slow solving, and tells you what to do next in plain language."
        points={[
          { icon: Sparkles, t: "Deterministic, explainable recommendations — no paid AI" },
          { icon: LineChart, t: "First vs latest accuracy on comparable work" },
          { icon: ShieldCheck, t: "Private by design: no teacher or admin view of your data" },
        ]}
        visual={<AnalyticsVisual />}
      />

      {/* MISTAKES */}
      <Feature
        id="mistakes"
        flip
        eyebrow="04 · Mistake book & revision"
        title="Every wrong answer becomes a revision card."
        body="Incorrect answers land in your Mistake Book automatically. You decide why it happened — concept, calculation, silly slip, forgotten formula, time pressure or a guess — then retry, mark it revised and track whether you get it right the second time."
        points={[
          { icon: NotebookPen, t: "Classify mistakes yourself; Kvest never guesses why" },
          { icon: BookMarked, t: "Bookmarks and weak topics feed revision sessions" },
          { icon: CheckCircle2, t: "See which mistakes you've actually fixed" },
        ]}
        visual={<MistakeVisual />}
      />

      {/* HOW */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-24">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">How Kvest works</p>
        <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">A loop you can run every day.</h2>
        <ol className="mt-12 grid gap-4 md:grid-cols-4">
          {[
            ["Practise", "Pick a chapter or a mixed set and solve with instant feedback."],
            ["Test", "Sit a timed mock under exam conditions."],
            ["Analyse", "See accuracy, speed and the chapters pulling you down."],
            ["Revise", "Work through your Mistake Book until the fixes stick."],
          ].map(([t, d], i) => (
            <li key={t} className="relative rounded-2xl border border-line bg-surface p-5">
              <span className="font-mono text-xs text-subtle">0{i + 1}</span>
              <h3 className="mt-6 text-lg font-semibold tracking-tight">{t}</h3>
              <p className="mt-1 text-sm text-muted">{d}</p>
              {i < 3 ? <ArrowRight className="absolute -right-3 top-1/2 hidden h-5 w-5 -translate-y-1/2 rounded-full bg-bg text-subtle md:block" /> : null}
            </li>
          ))}
        </ol>
      </section>

      {/* EXAMS */}
      <section className="border-t border-line bg-surface/50">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-semibold tracking-tight">Supported examinations</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              { n: "JEE Main", s: "Physics · Chemistry · Mathematics", d: "Single-correct MCQs and numerical-answer questions with configurable marking." },
              { n: "JEE Advanced", s: "Physics · Chemistry · Mathematics", d: "Adds multiple-correct questions with partial marking." },
              { n: "NEET UG", s: "Physics · Chemistry · Biology", d: "Botany, zoology, genetics, physiology, ecology, biotechnology and more." },
            ].map((e) => (
              <div key={e.n} className="rounded-2xl border border-line bg-surface p-6">
                <h3 className="text-xl font-semibold tracking-tight">{e.n}</h3>
                <p className="mt-1 font-mono text-xs text-primary dark:text-accent">{e.s}</p>
                <p className="mt-4 text-sm text-muted">{e.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-line bg-[linear-gradient(120deg,var(--primary-soft),transparent_70%)] p-8 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-2xl font-semibold tracking-tight">Start your quest today.</h3>
              <p className="mt-1 text-muted">Free forever for students. Takes less than a minute.</p>
            </div>
            <LinkButton href={user ? "/dashboard" : "/signup"} size="lg">
              {user ? "Go to dashboard" : "Create free account"} <ArrowRight className="h-4 w-4" />
            </LinkButton>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo />
            <p className="mt-2 max-w-sm text-xs text-subtle">
              Kvest is an independent preparation tool and is not affiliated with NTA or any exam authority. Sample questions are
              original practice questions, not previous-year papers.
            </p>
          </div>
          <div className="flex gap-6">
            <Link href="/login" className="hover:text-fg">Log in</Link>
            <Link href="/signup" className="hover:text-fg">Sign up</Link>
            <a href="#how" className="hover:text-fg">How it works</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Feature({
  id, eyebrow, title, body, points, visual, flip,
}: {
  id: string; eyebrow: string; title: string; body: string;
  points: { icon: React.ComponentType<{ className?: string }>; t: string }[];
  visual: React.ReactNode; flip?: boolean;
}) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
      <div className={`grid items-center gap-12 lg:grid-cols-2 ${flip ? "lg:[&>*:first-child]:order-2" : ""}`}>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">{eyebrow}</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-[34px]">{title}</h2>
          <p className="mt-4 leading-relaxed text-muted">{body}</p>
          <ul className="mt-6 space-y-3">
            {points.map(({ icon: Icon, t }) => (
              <li key={t} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary dark:text-accent"><Icon className="h-3.5 w-3.5" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div>{visual}</div>
      </div>
    </section>
  );
}

function Frame({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-1.5 shadow-[0_30px_80px_-40px_rgba(80,40,160,0.45)]">
      <div className="flex items-center gap-1.5 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-surface-3" />
        <span className="h-2.5 w-2.5 rounded-full bg-surface-3" />
        <span className="h-2.5 w-2.5 rounded-full bg-surface-3" />
        <span className="ml-3 font-mono text-[10px] uppercase tracking-wider text-subtle">{label}</span>
      </div>
      <div className="rounded-xl border border-line bg-bg p-4">{children}</div>
    </div>
  );
}

function HeroPreview() {
  const bars = [32, 45, 41, 58, 52, 66, 71];
  return (
    <div className="relative animate-rise [animation-delay:120ms]">
      <Frame label="Example dashboard · illustration">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Good evening 👋</p>
            <p className="text-xs text-muted">Target: JEE Main</p>
          </div>
          <span className="rounded-md bg-primary-soft px-2 py-1 font-mono text-[10px] text-primary dark:text-accent">streak · 6d</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[["Attempted", "214"], ["Accuracy", "68%"], ["Mocks", "5"]].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-line bg-surface p-2.5">
              <p className="text-[10px] text-muted">{k}</p>
              <p className="mt-1 text-lg font-semibold tabular">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-line bg-surface p-3">
          <p className="text-[11px] text-muted">Weekly accuracy</p>
          <div className="mt-3 flex h-24 items-end gap-2">
            {bars.map((b, i) => (
              <div key={i} className="flex-1 rounded-t bg-primary/80" style={{ height: `${b}%`, opacity: 0.45 + i * 0.08 }} />
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-line bg-surface p-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-soft text-warning"><Target className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium">Focus on Rotational Motion</p>
            <p className="truncate text-[11px] text-muted">Accuracy 38% — revise fundamentals, then 15 easy questions.</p>
          </div>
          <span className="rounded-md bg-primary px-2 py-1 text-[10px] text-primary-fg">Practise</span>
        </div>
      </Frame>
    </div>
  );
}

function BankVisual() {
  return (
    <Frame label="Question bank">
      <div className="flex flex-wrap gap-1.5">
        {["Physics", "Mechanics", "Rotational Motion", "Hard", "Numerical"].map((c, i) => (
          <span key={c} className={`rounded-md border px-2 py-1 text-[11px] ${i < 3 ? "border-primary/40 bg-primary-soft text-primary dark:text-accent" : "border-line text-muted"}`}>{c}</span>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {[
          ["A solid cylinder rolls without slipping down an incline…", "Hard", "Numerical"],
          ["Moment of inertia of a solid sphere about a tangent…", "Medium", "Single"],
          ["Angular momentum of a particle about the origin…", "Easy", "Single"],
        ].map(([q, d, t]) => (
          <div key={q} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3">
            <span className="h-2 w-2 rounded-full bg-primary/60" />
            <p className="min-w-0 flex-1 truncate text-xs">{q}</p>
            <span className="text-[10px] text-muted">{d}</span>
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{t}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function PaletteVisual() {
  const states = ["a", "a", "m", "a", "n", "v", "a", "am", "n", "a", "v", "v", "a", "m", "v", "v", "a", "n", "v", "v"];
  const cls: Record<string, string> = {
    a: "bg-success text-white",
    m: "bg-primary text-white",
    am: "bg-primary text-white ring-2 ring-success",
    n: "bg-danger text-white",
    v: "bg-surface-2 text-muted",
  };
  return (
    <Frame label="Mock exam">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">Physics · Q8 of 25</span>
        <span className="rounded-md bg-surface-2 px-2 py-1 font-mono text-xs tabular">01:42:18</span>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {states.map((s, i) => (
          <span key={i} className={`flex h-8 items-center justify-center rounded-md text-[11px] font-medium ${cls[s]}`}>{i + 1}</span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-success" />Answered</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-danger" />Not answered</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-primary" />Marked for review</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-surface-3" />Not visited</span>
      </div>
    </Frame>
  );
}

function AnalyticsVisual() {
  const rows = [["Mechanics", 74], ["Electrostatics", 61], ["Optics", 55], ["Rotational Motion", 38]] as const;
  return (
    <Frame label="Chapter accuracy">
      <div className="space-y-3">
        {rows.map(([c, v]) => (
          <div key={c}>
            <div className="flex justify-between text-xs"><span>{c}</span><span className="tabular text-muted">{v}%</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-surface-3"><div className={`h-full rounded-full ${v < 50 ? "bg-danger" : v < 65 ? "bg-warning" : "bg-success"}`} style={{ width: `${v}%` }} /></div>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-lg bg-surface p-3 text-[11px] text-muted"><span className="font-medium text-fg">Suggestion · </span>Revise the fundamentals of Rotational Motion and attempt 15 easy-level questions before moving to harder problems.</p>
    </Frame>
  );
}

function MistakeVisual() {
  return (
    <Frame label="Mistake book">
      {[
        ["Contact force between two blocks", "Calculation", "Fixed on retry"],
        ["Hybridisation of S in SF₆", "Formula forgotten", "To revise"],
        ["Geometrical isomerism", "Conceptual", "Revised"],
      ].map(([q, c, s]) => (
        <div key={q} className="mb-2 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 last:mb-0">
          <NotebookPen className="h-4 w-4 text-primary dark:text-accent" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{q}</p>
            <p className="text-[10px] text-muted">{c}</p>
          </div>
          <span className={`rounded px-1.5 py-0.5 text-[10px] ${s === "Fixed on retry" ? "bg-success-soft text-success" : s === "Revised" ? "bg-blue-soft text-blue" : "bg-warning-soft text-warning"}`}>{s}</span>
        </div>
      ))}
    </Frame>
  );
}
