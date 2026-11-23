"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock3,
  Eye,
  Flag,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { AnswerInput } from "./answer-input";
import { Html } from "@/components/html";
import { Button } from "@/components/ui/button";
import { Badge, difficultyTone } from "@/components/ui/misc";
import { api, formatKey } from "@/lib/api";
import { setBookmark } from "@/lib/bookmarks";
import { invalidateOverview } from "@/lib/overview";
import { renderMath } from "@/lib/render-math";
import { useAuth } from "@/lib/auth-context";
import { qtypeLabel } from "@/lib/exams";
import { cn } from "@/lib/utils";
import type { RenderedQuestion, StudentResponse } from "@/lib/types";

export interface SolverResult {
  isCorrect: boolean | null;
  partial: boolean;
  marks: number;
  correctOptions: string[];
  correctText: string;
}

export interface SolverProps {
  sessionId: string | null;
  mode: "practice" | "test";
  title: string;
  questions: RenderedQuestion[];
  initial: Record<string, { response: StudentResponse; result: SolverResult | null }>;
  completed?: boolean;
  bookmarked: string[];
  backHref: string;
  onFinished?: () => void;
}

function fmtClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function Solver({ sessionId, mode, title, questions, initial, completed = false, bookmarked, backHref, onFinished }: SolverProps) {
  const { session } = useAuth();
  const [solutions, setSolutions] = useState<Record<string, string>>({});
  const [loadingSol, setLoadingSol] = useState(false);
  const storageKey = sessionId ? `kvest-test-${sessionId}` : null;
  const [idx, setIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, StudentResponse>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v.response ?? {}]))
  );
  const [results, setResults] = useState<Record<string, SolverResult | null>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v.result]))
  );
  const [instant, setInstant] = useState(true);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [marks, setMarks] = useState<Set<string>>(new Set(bookmarked));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmFinish, setConfirmFinish] = useState(false);
  const times = useRef<Record<string, number>>({});
  const [tick, setTick] = useState(0);
  const q = questions[idx];
  const isTest = mode === "test";
  const reviewing = isTest && completed;

  // restore unsent test answers after a refresh
  useEffect(() => {
    if (!isTest || completed || !storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (saved?.responses) setResponses((r) => ({ ...saved.responses, ...r }));
      if (saved?.times) times.current = saved.times;
    } catch {}
  }, [isTest, completed, storageKey]);

  useEffect(() => {
    if (!isTest || completed || !storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ responses, times: times.current }));
    } catch {}
  }, [responses, isTest, completed, storageKey, tick]);

  // per-question timer
  useEffect(() => {
    if (!q || reviewing) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const done = results[q.id] && !isTest;
      if (done) return;
      times.current[q.id] = (times.current[q.id] ?? 0) + 1;
      setTick((n) => n + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [q, results, isTest, reviewing]);

  const go = useCallback(
    (n: number) => {
      setError(null);
      setIdx((i) => Math.max(0, Math.min(questions.length - 1, i + n)));
    },
    [questions.length]
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const answeredCount = useMemo(
    () => questions.filter((x) => (isTest ? hasAnswer(responses[x.id]) : results[x.id])).length,
    [questions, responses, results, isTest]
  );

  if (!q) return null;
  const response = responses[q.id] ?? {};
  const result = results[q.id] ?? null;
  const showResult = Boolean(result) && (reviewing || (!isTest && (instant || revealed.has(q.id))));
  const locked = reviewing || (!isTest && Boolean(result));

  function setResponse(v: StudentResponse) {
    setResponses((r) => ({ ...r, [q.id]: v }));
  }

  function submitOne() {
    if (!hasAnswer(response)) {
      setError("Choose an answer first.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const g = await api.submitAnswer(q.id, sessionId, response, Math.min(36000, times.current[q.id] ?? 0));
        invalidateOverview();
        setResults((r) => ({
          ...r,
          [q.id]: { isCorrect: g.c, partial: g.p, marks: Number(g.m), correctOptions: g.k ?? [], correctText: formatKey(q.qtype, g) },
        }));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    });
  }

  function retry() {
    setResults((r) => ({ ...r, [q.id]: null }));
    setResponses((r) => ({ ...r, [q.id]: {} }));
    setRevealed((s) => {
      const n = new Set(s);
      n.delete(q.id);
      return n;
    });
    times.current[q.id] = 0;
  }

  function finishTest() {
    if (!sessionId) return;
    setConfirmFinish(false);
    startTransition(async () => {
      try {
        await api.submitTestSession(
          sessionId,
          questions
            .filter((x) => hasAnswer(responses[x.id]))
            .map((x) => ({ q: x.id, r: responses[x.id], t: Math.round(Math.min(36000, times.current[x.id] ?? 0)) }))
        );
        invalidateOverview();
        try {
          if (storageKey) localStorage.removeItem(storageKey);
        } catch {}
        onFinished?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not submit. Check your connection and try again.");
      }
    });
  }

  function toggleBookmark() {
    const id = q.id;
    setMarks((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    const on = !marks.has(id);
    if (!session) return;
    setBookmark(id, on, session.user.id).catch(() =>
      setMarks((s) => {
        const n = new Set(s);
        if (on) n.delete(id);
        else n.add(id);
        return n;
      })
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={backHref} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:bg-surface-2 hover:text-fg" aria-label="Back">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-xs text-muted">
            {isTest ? (reviewing ? "Test complete · review" : "Test mode · answers revealed after you finish") : "Practice mode"} · {answeredCount}/{questions.length}{" "}
            {isTest && !reviewing ? "answered" : "done"}
          </p>
        </div>
        {!isTest ? (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs text-muted">
            <input type="checkbox" checked={instant} onChange={(e) => setInstant(e.target.checked)} className="accent-[var(--primary)]" />
            Check answers instantly
          </label>
        ) : !reviewing ? (
          confirmFinish ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1">
              <span className="text-xs text-muted">Finish with {answeredCount}/{questions.length} answered?</span>
              <Button size="sm" onClick={finishTest} disabled={pending}>Yes, finish</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmFinish(false)}>Cancel</Button>
            </div>
          ) : (
            <Button onClick={() => setConfirmFinish(true)} disabled={pending}>
              <Flag className="h-4 w-4" /> {pending ? "Submitting…" : "Finish test"}
            </Button>
          )
        ) : null}
      </div>

      {/* Progress pills */}
      <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1">
        {questions.map((x, i) => {
          const r = results[x.id];
          const visibleResult = r && (reviewing || (!isTest && (instant || revealed.has(x.id))));
          return (
            <button
              key={x.id}
              onClick={() => {
                setError(null);
                setIdx(i);
              }}
              aria-label={`Question ${i + 1}`}
              aria-current={i === idx}
              className={cn(
                "flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-xs transition-colors",
                i === idx ? "border-primary text-fg ring-2 ring-primary/25" : "border-line text-muted hover:border-line-strong",
                visibleResult && r.isCorrect && "border-success/50 bg-success-soft text-success",
                visibleResult && !r.isCorrect && "border-danger/50 bg-danger-soft text-danger",
                !visibleResult && (isTest ? hasAnswer(responses[x.id]) : r) && "bg-primary-soft text-primary dark:text-accent"
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      <div key={q.id} className="grid animate-rise gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Statement */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs text-subtle">Q{idx + 1} · {q.code}</span>
            <Badge tone={difficultyTone(q.difficulty)} className="capitalize">{q.difficulty}</Badge>
            <Badge>{qtypeLabel(q.qtype)}</Badge>
            {q.is_sample ? <Badge tone="warning">Sample</Badge> : null}
            <span className="ml-auto flex items-center gap-1 font-mono text-xs text-subtle tabular">
              <Clock3 className="h-3.5 w-3.5" />
              {fmtClock(times.current[q.id] ?? 0)}
            </span>
            <button
              onClick={toggleBookmark}
              aria-pressed={marks.has(q.id)}
              aria-label={marks.has(q.id) ? "Remove bookmark" : "Bookmark question"}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
            >
              {marks.has(q.id) ? <BookmarkCheck className="h-4 w-4 text-primary dark:text-accent" /> : <Bookmark className="h-4 w-4" />}
            </button>
          </div>
          <p className="mb-3 text-xs text-muted">
            {q.subject} · {q.chapter}
            {q.topic ? ` · ${q.topic}` : ""}
          </p>
          <Html html={q.statementHtml} className="text-[15.5px]" />
          {q.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="Question figure" loading="lazy" className="mt-4 max-h-80 rounded-lg border border-line bg-white object-contain" />
          ) : null}
          <p className="mt-6 text-xs text-subtle">
            +{q.marks} correct · −{q.negative_marks} wrong{q.source ? ` · ${q.source}` : ""}
            {q.year ? ` · ${q.year}` : ""}
          </p>
        </section>

        {/* Answer */}
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <AnswerInput
            qtype={q.qtype}
            options={q.options}
            value={response}
            onChange={setResponse}
            disabled={locked || pending}
            correctOptions={showResult ? result!.correctOptions : null}
          />

          {error ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}

          {showResult && result ? (
            <div className="animate-rise space-y-3">
              <div
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium",
                  result.isCorrect ? "bg-success-soft text-success" : result.partial ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger"
                )}
              >
                {result.isCorrect ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                {result.isCorrect ? "Correct" : result.partial ? "Partially correct" : result.isCorrect === null ? "Not answered" : "Incorrect"}
                <span className="ml-auto font-mono text-xs">{result.marks > 0 ? "+" : ""}{result.marks}</span>
              </div>
              {q.qtype === "numerical" || !result.isCorrect ? (
                <p className="text-sm">
                  <span className="text-muted">Correct answer: </span>
                  <span className="font-mono font-medium">{result.correctText}</span>
                </p>
              ) : null}
              {solutions[q.id] !== undefined ? (
                <div className="rounded-xl border border-line bg-surface-2 p-4">
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-subtle">Solution</p>
                  {solutions[q.id] ? <Html html={solutions[q.id]} className="text-sm" /> : <p className="text-sm text-muted">No written solution yet.</p>}
                </div>
              ) : (
                <Button
                  variant="soft"
                  size="sm"
                  disabled={loadingSol}
                  onClick={async () => {
                    setLoadingSol(true);
                    try {
                      const s = await api.solution(q.id);
                      setSolutions((m) => ({ ...m, [q.id]: renderMath(s.sol ?? "") }));
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setLoadingSol(false);
                    }
                  }}
                >
                  <Eye className="h-4 w-4" /> {loadingSol ? "Loading…" : "Show solution"}
                </Button>
              )}
            </div>
          ) : null}

          {!isTest && result && !showResult ? (
            <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm text-muted">
              Answer recorded.
              <Button size="sm" variant="soft" className="ml-auto" onClick={() => setRevealed((s) => new Set(s).add(q.id))}>
                <Eye className="h-4 w-4" /> Reveal
              </Button>
            </div>
          ) : null}

          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Button variant="secondary" onClick={() => go(-1)} disabled={idx === 0}>
              <ArrowLeft className="h-4 w-4" /> Prev
            </Button>
            {!isTest && !result ? (
              <Button onClick={submitOne} disabled={pending || !hasAnswer(response)}>
                {pending ? "Checking…" : "Submit answer"}
              </Button>
            ) : null}
            {!isTest && result ? (
              <Button variant="outline" onClick={retry}>
                <RotateCcw className="h-4 w-4" /> Retry
              </Button>
            ) : null}
            {isTest && !reviewing ? (
              <Button variant="ghost" onClick={() => setResponse({})} disabled={!hasAnswer(response)}>
                Clear
              </Button>
            ) : null}
            <Button variant={idx === questions.length - 1 ? "secondary" : "primary"} className="ml-auto" onClick={() => go(1)} disabled={idx === questions.length - 1}>
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function hasAnswer(r: StudentResponse | undefined) {
  if (!r) return false;
  return Boolean((r.options && r.options.length) || (r.numeric && r.numeric.trim()));
}
