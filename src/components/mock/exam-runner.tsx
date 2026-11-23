"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronLeft, CloudOff, CloudUpload, Flag, Grid3x3, Loader2, Send, X } from "lucide-react";
import { AnswerInput } from "@/components/practice/answer-input";
import { Html } from "@/components/html";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { saveMockResponsesAction, submitMockAction } from "@/actions/mocks";
import { qtypeLabel } from "@/lib/exams";
import { cn } from "@/lib/utils";
import type { RenderedQuestion, StudentResponse } from "@/lib/types";

type QState = "not_visited" | "not_answered" | "answered" | "marked" | "answered_marked";

export interface ExamQuestion extends RenderedQuestion {
  section: string;
}

interface Props {
  attemptId: string;
  title: string;
  questions: ExamQuestion[];
  initial: Record<string, { response: StudentResponse; state: QState; time: number }>;
  deadline: number; // epoch ms (server)
  serverNow: number; // epoch ms when the page was rendered
  marking: Record<string, { correct: number; wrong: number; partial?: number }>;
}

const STATE_STYLE: Record<QState, string> = {
  not_visited: "bg-surface-2 text-muted border-line",
  not_answered: "bg-danger text-white border-danger",
  answered: "bg-success text-white border-success",
  marked: "bg-primary text-white border-primary",
  answered_marked: "bg-primary text-white border-primary ring-2 ring-success ring-offset-1 ring-offset-surface",
};

const LEGEND: { s: QState; label: string }[] = [
  { s: "answered", label: "Answered" },
  { s: "not_answered", label: "Not answered" },
  { s: "not_visited", label: "Not visited" },
  { s: "marked", label: "Marked for review" },
  { s: "answered_marked", label: "Answered & marked" },
];

function hasAnswer(r?: StudentResponse) {
  return Boolean(r && ((r.options && r.options.length) || (r.numeric && r.numeric.trim())));
}

function clock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ExamRunner({ attemptId, title, questions, initial, deadline, serverNow, marking }: Props) {
  const router = useRouter();
  const storageKey = `kvest-mock-${attemptId}`;
  const offset = useRef(serverNow - Date.now());
  const [idx, setIdx] = useState(() => {
    const i = questions.findIndex((q) => (initial[q.id]?.state ?? "not_visited") === "not_visited");
    return i === -1 ? 0 : i;
  });
  const [responses, setResponses] = useState<Record<string, StudentResponse>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, initial[q.id]?.response ?? {}]))
  );
  const [states, setStates] = useState<Record<string, QState>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, initial[q.id]?.state ?? "not_visited"]))
  );
  const times = useRef<Record<string, number>>(Object.fromEntries(questions.map((q) => [q.id, initial[q.id]?.time ?? 0])));
  const dirty = useRef<Set<string>>(new Set());
  const [remaining, setRemaining] = useState(deadline - serverNow);
  const [sync, setSync] = useState<"saved" | "saving" | "offline">("saved");
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const submittedRef = useRef(false);
  const flushing = useRef(false);
  const responsesRef = useRef(responses);
  const statesRef = useRef(states);
  responsesRef.current = responses;
  statesRef.current = states;

  const q = questions[idx];
  const sections = useMemo(() => {
    const out: { name: string; first: number; count: number }[] = [];
    questions.forEach((x, i) => {
      const name = x.section || "Questions";
      const last = out[out.length - 1];
      if (last && last.name === name) last.count++;
      else out.push({ name, first: i, count: 1 });
    });
    return out;
  }, [questions]);

  // Recover unsynced local changes (e.g. after a refresh while offline)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as null | {
        responses: Record<string, StudentResponse>;
        states: Record<string, QState>;
        times: Record<string, number>;
        dirty: string[];
      };
      if (saved?.dirty?.length) {
        setResponses((r) => ({ ...r, ...Object.fromEntries(saved.dirty.map((id) => [id, saved.responses[id] ?? {}])) }));
        setStates((s) => ({ ...s, ...Object.fromEntries(saved.dirty.map((id) => [id, saved.states[id] ?? "not_answered"])) }));
        saved.dirty.forEach((id) => {
          times.current[id] = Math.max(times.current[id] ?? 0, saved.times?.[id] ?? 0);
          dirty.current.add(id);
        });
      }
    } catch {}
  }, [storageKey]);

  const backup = useCallback(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ responses: responsesRef.current, states: statesRef.current, times: times.current, dirty: [...dirty.current] })
      );
    } catch {}
  }, [storageKey]);

  const flush = useCallback(async () => {
    if (flushing.current || submittedRef.current || !dirty.current.size) return true;
    flushing.current = true;
    const ids = [...dirty.current];
    setSync("saving");
    try {
      const res = await saveMockResponsesAction({
        attemptId,
        items: ids.map((id) => {
          const st = statesRef.current[id];
          return {
            questionId: id,
            response: responsesRef.current[id] ?? {},
            state: st === "not_visited" ? "not_answered" : st,
            timeSpent: Math.round(times.current[id] ?? 0),
          };
        }),
      });
      if (res.ok) {
        ids.forEach((id) => dirty.current.delete(id));
        offset.current = res.serverNow - Date.now();
        setSync("saved");
        backup();
        return true;
      }
      if (res.closed) {
        submittedRef.current = true;
        router.replace(`/mocks/result/${attemptId}`);
        return false;
      }
      setSync("offline");
      return false;
    } catch {
      setSync("offline");
      backup();
      return false;
    } finally {
      flushing.current = false;
    }
  }, [attemptId, backup, router]);

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (submittedRef.current) return;
      setSubmitting(true);
      setConfirm(false);
      // make sure the time spent on every visited question reaches the server
      Object.entries(times.current).forEach(([id, t]) => t > 0 && dirty.current.add(id));
      await flush();
      for (let i = 0; i < 6; i++) {
        try {
          const res = await submitMockAction({ attemptId, auto });
          if (res.ok) {
            submittedRef.current = true;
            try {
              localStorage.removeItem(storageKey);
            } catch {}
            router.replace(`/mocks/result/${attemptId}`);
            return;
          }
        } catch {}
        setSync("offline");
        await new Promise((r) => setTimeout(r, 4000));
      }
      setSubmitting(false);
    },
    [attemptId, flush, router, storageKey]
  );

  // Timer
  useEffect(() => {
    const t = setInterval(() => {
      const left = deadline - (Date.now() + offset.current);
      setRemaining(left);
      if (document.visibilityState === "visible" && q) times.current[q.id] = (times.current[q.id] ?? 0) + 1;
      if (left <= 0 && !submittedRef.current) doSubmit(true);
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, q, doSubmit]);

  // Periodic autosave + reconnect handling
  useEffect(() => {
    // Only talk to the server when something actually changed (answers, flags).
    // Time per question rides along with those saves and with the final submit.
    const t = setInterval(() => {
      if (dirty.current.size) flush();
    }, 15000);
    const online = () => flush();
    const hide = () => {
      if (document.visibilityState === "hidden") {
        if (q) dirty.current.add(q.id);
        backup();
        flush();
      }
    };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [flush, q, backup]);

  // Visiting a question marks it "not answered" if never visited
  useEffect(() => {
    if (!q) return;
    setStates((s) => (s[q.id] === "not_visited" ? { ...s, [q.id]: "not_answered" } : s));
  }, [q]);

  if (!q) return null;
  const response = responses[q.id] ?? {};
  const rule = marking[q.qtype];

  function updateResponse(v: StudentResponse) {
    const id = q.id;
    responsesRef.current = { ...responsesRef.current, [id]: v };
    setResponses(responsesRef.current);
    dirty.current.add(id);
    backup();
  }

  function commit(nextState: QState, move: number) {
    const id = q.id;
    statesRef.current = { ...statesRef.current, [id]: nextState };
    setStates(statesRef.current);
    dirty.current.add(id);
    backup();
    flush();
    if (move) setIdx((i) => Math.min(questions.length - 1, Math.max(0, i + move)));
  }

  const counts = questions.reduce(
    (acc, x) => {
      acc[states[x.id]]++;
      return acc;
    },
    { not_visited: 0, not_answered: 0, answered: 0, marked: 0, answered_marked: 0 } as Record<QState, number>
  );
  const lowTime = remaining < 5 * 60 * 1000;

  const palette = (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px] text-muted">
        {LEGEND.map(({ s, label }) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("flex h-5 min-w-5 items-center justify-center rounded border px-1 text-[10px] font-semibold", STATE_STYLE[s])}>{counts[s]}</span>
            {label}
          </span>
        ))}
      </div>
      <div className="scrollbar-thin mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
        {sections.map((sec) => (
          <div key={sec.name + sec.first}>
            <p className="mb-2 text-xs font-semibold">{sec.name}</p>
            <div className="grid grid-cols-5 gap-1.5">
              {questions.slice(sec.first, sec.first + sec.count).map((x, j) => {
                const i = sec.first + j;
                return (
                  <button
                    key={x.id}
                    onClick={() => {
                      setIdx(i);
                      setPaletteOpen(false);
                    }}
                    aria-label={`Question ${i + 1}, ${states[x.id].replace("_", " ")}`}
                    aria-current={i === idx}
                    className={cn(
                      "flex h-9 items-center justify-center rounded-md border text-xs font-semibold tabular transition-transform hover:scale-105",
                      STATE_STYLE[states[x.id]],
                      i === idx && "outline-2 outline-offset-2 outline-fg"
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <Button className="mt-4 w-full" onClick={() => setConfirm(true)} disabled={submitting}>
        <Send className="h-4 w-4" /> Submit test
      </Button>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            {sync === "saving" ? <Loader2 className="h-3 w-3 animate-spin" /> : sync === "offline" ? <CloudOff className="h-3 w-3 text-warning" /> : <CloudUpload className="h-3 w-3 text-success" />}
            {sync === "saving" ? "Saving…" : sync === "offline" ? "Offline — answers kept on this device, will sync" : "All answers saved"}
          </p>
        </div>
        <div
          role="timer"
          aria-live="off"
          className={cn("rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold tabular", lowTime ? "border-danger/50 bg-danger-soft text-danger" : "border-line bg-surface-2")}
        >
          {clock(remaining)}
        </div>
        <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setPaletteOpen(true)} aria-label="Open question palette">
          <Grid3x3 className="h-4 w-4" />
        </Button>
      </header>

      {/* Section tabs */}
      {sections.length > 1 ? (
        <div className="scrollbar-thin flex gap-1 overflow-x-auto border-b border-line bg-surface px-4 py-2">
          {sections.map((s) => {
            const active = idx >= s.first && idx < s.first + s.count;
            return (
              <button key={s.name + s.first} onClick={() => setIdx(s.first)} className={cn("rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap", active ? "bg-primary-soft text-primary dark:text-accent" : "text-muted hover:bg-surface-2")}>
                {s.name}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-1">
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-8">
          <div key={q.id} className="mx-auto max-w-3xl animate-fade">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Question {idx + 1}</span>
              <Badge>{qtypeLabel(q.qtype)}</Badge>
              {rule ? (
                <span className="text-xs text-muted">
                  +{rule.correct} / {rule.wrong}
                  {q.qtype === "multiple" && rule.partial ? ` · partial +${rule.partial} each` : ""}
                </span>
              ) : null}
            </div>
            <Html html={q.statementHtml} className="text-[15.5px]" />
            {q.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={q.image_url} alt="Question figure" className="mt-4 max-h-80 rounded-lg border border-line bg-white object-contain" />
            ) : null}
            <div className="mt-6">
              <AnswerInput qtype={q.qtype} options={q.options} value={response} onChange={updateResponse} disabled={submitting} />
            </div>
          </div>
        </main>
        <aside className="sticky top-[53px] hidden h-[calc(100dvh-53px)] w-80 shrink-0 border-l border-line bg-surface p-4 lg:block">{palette}</aside>
      </div>

      {/* Action bar */}
      <footer className="sticky bottom-0 z-20 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}>
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { updateResponse({}); commit("not_answered", 0); }} disabled={!hasAnswer(response) || submitting}>
            <X className="h-4 w-4" /> Clear response
          </Button>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="soft" size="sm" onClick={() => commit(hasAnswer(response) ? "answered_marked" : "marked", 1)} disabled={submitting}>
              <Flag className="h-4 w-4" /> Mark for review & next
            </Button>
            <Button size="sm" onClick={() => commit(hasAnswer(response) ? "answered" : "not_answered", 1)} disabled={submitting}>
              Save & next
            </Button>
          </div>
        </div>
      </footer>

      {/* Mobile palette */}
      {paletteOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/40" aria-label="Close palette" onClick={() => setPaletteOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 max-h-[80dvh] rounded-t-2xl border-t border-line bg-surface p-4 animate-rise">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">Questions</p>
              <button onClick={() => setPaletteOpen(false)} aria-label="Close" className="rounded-lg p-1 hover:bg-surface-2"><X className="h-5 w-5" /></button>
            </div>
            <div className="h-[60dvh]">{palette}</div>
          </div>
        </div>
      ) : null}

      {/* Confirm submit */}
      {confirm || submitting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 animate-fade" />
          <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="relative w-full max-w-md rounded-2xl border border-line bg-surface p-6 animate-rise">
            {submitting ? (
              <div className="py-6 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                <p className="mt-3 font-medium">Submitting your test…</p>
                <p className="mt-1 text-sm text-muted">Please keep this page open.</p>
              </div>
            ) : (
              <>
                <h2 id="submit-title" className="text-lg font-semibold">Submit this test?</h2>
                <p className="mt-1 text-sm text-muted">You can&apos;t change answers after submitting.</p>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  {[
                    ["Answered", counts.answered + counts.answered_marked],
                    ["Not answered", counts.not_answered],
                    ["Marked for review", counts.marked + counts.answered_marked],
                    ["Not visited", counts.not_visited],
                  ].map(([k, v]) => (
                    <div key={k as string} className="rounded-lg bg-surface-2 px-3 py-2">
                      <dt className="text-xs text-muted">{k}</dt>
                      <dd className="font-semibold tabular">{v}</dd>
                    </div>
                  ))}
                </dl>
                {counts.marked + counts.answered_marked > 0 ? (
                  <p className="mt-3 flex items-start gap-2 text-xs text-warning">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Answers marked for review are still evaluated if an option is selected.
                  </p>
                ) : null}
                <div className="mt-6 flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setConfirm(false)}>Keep working</Button>
                  <Button onClick={() => doSubmit(false)}>Submit</Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
