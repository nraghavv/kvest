"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, CloudOff, CloudUpload, Delete, Grid3x3, Loader2, Moon, Sun, X } from "lucide-react";
import { Html } from "@/components/html";
import { LogoMark } from "@/components/logo";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { invalidateOverview } from "@/lib/overview";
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

const LEGEND: { s: QState; label: string }[] = [
  { s: "not_visited", label: "Not Visited" },
  { s: "not_answered", label: "Not Answered" },
  { s: "answered", label: "Answered" },
  { s: "marked", label: "Marked for Review" },
  { s: "answered_marked", label: "Answered & Marked for Review (will be considered for evaluation)" },
];

/** NTA-style palette shapes: grey box, red (cut bottom), green (cut top), purple circle, purple circle + green tick. */
function StateChip({ state, small, children }: { state: QState; small?: boolean; children: React.ReactNode }) {
  const size = small ? "h-6 min-w-7 text-[11px]" : "h-9 w-11 text-[13px]";
  const base = cn("relative inline-flex shrink-0 items-center justify-center px-1 font-bold tabular", size);
  if (state === "not_visited") return <span className={cn(base, "rounded border border-slate-300 bg-[var(--nta-surface)] text-slate-700")}>{children}</span>;
  if (state === "not_answered")
    return <span className={cn(base, "bg-[#e5492f] text-white")} style={{ clipPath: "polygon(0 0,100% 0,100% 68%,82% 100%,18% 100%,0 68%)" }}>{children}</span>;
  if (state === "answered")
    return <span className={cn(base, "bg-[#2e9e47] text-white")} style={{ clipPath: "polygon(18% 0,82% 0,100% 32%,100% 100%,0 100%,0 32%)" }}>{children}</span>;
  const circle = small ? "h-6 w-6" : "h-9 w-9";
  return (
    <span className={cn(base, circle, "min-w-0 rounded-full bg-[#6b3fa0] px-0 text-white")}>
      {children}
      {state === "answered_marked" ? (
        <span className={cn("absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full bg-[#2e9e47] ring-2 ring-[var(--nta-surface)]", small ? "size-2.5" : "size-3.5")}>
          <Check className={small ? "h-2 w-2" : "h-2.5 w-2.5"} strokeWidth={4} />
        </span>
      ) : null}
    </span>
  );
}

/** Options with NTA-style radio/checkbox circles. */
function NtaOptions({ qtype, options, value, onChange, disabled }: {
  qtype: string; options: { label: string; html: string }[]; value: StudentResponse; onChange: (v: StudentResponse) => void; disabled?: boolean;
}) {
  const chosen = new Set(value.options ?? []);
  const toggle = (label: string) => {
    if (disabled) return;
    if (qtype === "single") return onChange(chosen.has(label) ? {} : { options: [label] });
    const next = new Set(chosen);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    onChange(next.size ? { options: [...next].sort() } : {});
  };
  return (
    <div role={qtype === "single" ? "radiogroup" : "group"} className="flex flex-col gap-2">
      {qtype === "multiple" ? <p className="text-[12px] text-slate-500">One or more options may be correct.</p> : null}
      {options.map((o, i) => {
        const on = chosen.has(o.label);
        return (
          <button
            key={o.label}
            type="button"
            role={qtype === "single" ? "radio" : "checkbox"}
            aria-checked={on}
            disabled={disabled}
            onClick={() => toggle(o.label)}
            className={cn("flex w-full items-start gap-3 rounded border px-3 py-2.5 text-left transition-colors",
              on ? "border-[#2f6fb5] bg-[var(--nta-chosen)]" : "border-slate-200 bg-[var(--nta-surface)] hover:border-slate-300 hover:bg-slate-50")}
          >
            <span className={cn("mt-1 grid size-[18px] shrink-0 place-items-center border-2", qtype === "single" ? "rounded-full" : "rounded-sm", on ? "border-[#2f6fb5]" : "border-slate-400")}>
              {on ? <span className={cn("bg-[#2f6fb5]", qtype === "single" ? "size-2 rounded-full" : "size-2.5 rounded-[1px]")} /> : null}
            </span>
            <span className="mt-0.5 shrink-0 text-[14px] font-semibold text-slate-600">({i + 1})</span>
            <Html html={o.html} className="min-w-0 flex-1 text-[15px]" />
          </button>
        );
      })}
    </div>
  );
}

/** NTA virtual keypad for numerical-answer questions. */
function NumericPad({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const press = (k: string) => {
    if (disabled) return;
    if (k === "back") return onChange(value.slice(0, -1));
    if (k === "clear") return onChange("");
    if (k === "-" && value.length) return;
    if (k === "." && value.includes(".")) return;
    if (value.length >= 12) return;
    onChange(value + k);
  };
  const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "-"];
  return (
    <div className="w-full max-w-[260px]">
      <input
        aria-label="Your answer"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.\-]/g, "").slice(0, 12))}
        placeholder="Enter your answer"
        className="h-11 w-full rounded border-2 border-slate-300 bg-[var(--nta-surface)] px-3 font-mono text-lg text-slate-900 tabular focus:border-[#2f6fb5] focus:outline-none"
      />
      <div className="mt-2 grid grid-cols-3 gap-1.5 rounded border border-slate-200 bg-slate-50 p-2">
        <button type="button" onClick={() => press("back")} className="col-span-3 flex h-9 items-center justify-center gap-1.5 rounded border border-slate-300 bg-[var(--nta-surface)] text-[13px] font-semibold text-slate-700 hover:bg-slate-100">
          <Delete className="h-4 w-4" /> Backspace
        </button>
        {keys.map((k) => (
          <button key={k} type="button" onClick={() => press(k)} className="h-10 rounded border border-slate-300 bg-[var(--nta-surface)] font-mono text-base font-bold text-slate-800 hover:bg-slate-100 active:bg-slate-200">
            {k}
          </button>
        ))}
        <button type="button" onClick={() => press("clear")} className="col-span-3 h-9 rounded border border-slate-300 bg-[var(--nta-surface)] text-[13px] font-semibold text-slate-700 hover:bg-slate-100">Clear All</button>
      </div>
    </div>
  );
}

/** Faint diagonal watermark tiled behind the question, like the NTA test screen. */
function Watermark({ text, dark }: { text: string; dark?: boolean }) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='200'><text x='50%' y='50%' text-anchor='middle' dominant-baseline='middle' transform='rotate(-28 170 100)' font-family='Arial, sans-serif' font-size='17' font-weight='700' fill='${dark ? "#e6e9f5" : "#0f172a"}' fill-opacity='${dark ? 0.045 : 0.055}'>${esc}</text></svg>`;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0 select-none"
      style={{ backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, backgroundRepeat: "repeat", backgroundSize: "340px 200px", minHeight: "100%" }}
    />
  );
}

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
  const { profile } = useAuth();
  const candidate = profile?.display_name || "Candidate";
  const watermark = `${profile?.username ?? profile?.email ?? candidate} · KVEST · ${attemptId.slice(0, 8).toUpperCase()}`;
  const storageKey = `kvest-mock-${attemptId}`;
  // Light by default: it matches the real NTA screen. Dark is for long practice sessions.
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      setDark(localStorage.getItem("kvest-exam-theme") === "dark");
    } catch {}
  }, []);
  const toggleTheme = () =>
    setDark((d) => {
      try {
        localStorage.setItem("kvest-exam-theme", d ? "light" : "dark");
      } catch {}
      return !d;
    });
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
      const serverNow = await api.saveMock(
        attemptId,
        ids.map((id) => {
          const st = statesRef.current[id];
          return {
            q: id,
            r: responsesRef.current[id] ?? {},
            s: st === "not_visited" ? "not_answered" : st,
            t: Math.round(times.current[id] ?? 0),
          };
        })
      );
      ids.forEach((id) => dirty.current.delete(id));
      offset.current = Number(serverNow) - Date.now();
      setSync("saved");
      backup();
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/submitted|Time is up/i.test(msg)) {
        submittedRef.current = true;
        router.replace(`/mocks/result/?id=${attemptId}`);
        return false;
      }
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
          await api.submitMock(attemptId, auto);
          submittedRef.current = true;
          invalidateOverview();
          try {
            localStorage.removeItem(storageKey);
          } catch {}
          router.replace(`/mocks/result/?id=${attemptId}`);
          return;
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

  const answeredNow = hasAnswer(response);
  const secIdx = sections.findIndex((sec) => idx >= sec.first && idx < sec.first + sec.count);
  const go = (i: number) => setIdx(Math.min(questions.length - 1, Math.max(0, i)));

  const palette = (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-b border-slate-200 pb-3 text-[12px] text-slate-700">
        {LEGEND.map(({ s, label }) => (
          <span key={s} className={cn("flex items-center gap-2", s === "answered_marked" && "col-span-2")}>
            <StateChip state={s} small>{counts[s]}</StateChip>
            <span className="leading-tight">{label}</span>
          </span>
        ))}
      </div>
      <div className="scrollbar-thin mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
        {sections.map((sec) => (
          <div key={sec.name + sec.first}>
            <p className="mb-2 rounded bg-[var(--nta-bar)] px-2 py-1 text-[12px] font-bold uppercase tracking-wide text-white">{sec.name}</p>
            <p className="mb-2 text-[11px] font-semibold text-slate-500">Choose a question</p>
            <div className="grid grid-cols-5 gap-2">
              {questions.slice(sec.first, sec.first + sec.count).map((x, j) => {
                const i = sec.first + j;
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => {
                      setIdx(i);
                      setPaletteOpen(false);
                    }}
                    aria-label={`Question ${i + 1}, ${states[x.id].replace("_", " ")}`}
                    aria-current={i === idx}
                    className={cn("flex justify-center rounded-md p-0.5", i === idx && "ring-2 ring-[#2f6fb5]")}
                  >
                    <StateChip state={states[x.id]}>{i + 1}</StateChip>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className={cn("nta flex h-dvh flex-col overflow-hidden bg-[var(--nta-surface)] text-slate-800", dark && "nta-dark")} onContextMenu={(e) => e.preventDefault()}>
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-[var(--nta-surface)] px-3 py-2 sm:px-5">
        <LogoMark className="h-8 w-8 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-slate-900 sm:text-sm">{title}</p>
          <p className="flex items-center gap-1.5 truncate text-[11px] text-slate-500">
            {sync === "saving" ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : sync === "offline" ? <CloudOff className="h-3 w-3 shrink-0 text-amber-600" /> : <CloudUpload className="h-3 w-3 shrink-0 text-green-600" />}
            <span className="truncate">{sync === "saving" ? "Saving…" : sync === "offline" ? "Offline: answers kept on this device" : "All answers saved"}</span>
          </p>
        </div>
        <div className="hidden items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 md:flex">
          <span className="grid size-8 place-items-center rounded bg-[var(--nta-bar)] text-xs font-bold text-white">{candidate.charAt(0).toUpperCase()}</span>
          <div className="text-[11px] leading-tight">
            <p className="text-slate-500">Candidate</p>
            <p className="max-w-[160px] truncate font-semibold text-slate-900">{candidate}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={dark}
            title={dark ? "Switch to light mode (matches the real NTA screen)" : "Switch to dark mode (easier on the eyes)"}
            className="flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-[var(--nta-surface)] px-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="hidden sm:inline">{dark ? "Light" : "Dark"}</span>
          </button>
        </div>
        <div role="timer" aria-live="off" className={cn("shrink-0 rounded-md px-2.5 py-1.5 text-right leading-tight", lowTime ? "bg-red-600 text-white" : "bg-[var(--nta-bar)] text-white")}>
          <p className="text-[10px] uppercase tracking-wide opacity-80">Time left</p>
          <p className="font-mono text-sm font-bold tabular sm:text-base">{clock(remaining)}</p>
        </div>
      </header>

      {/* Section tabs */}
      <div className="flex shrink-0 items-center gap-1 bg-[var(--nta-bar)] px-2 sm:px-4">
        <div className="scrollbar-thin flex min-w-0 flex-1 gap-1 overflow-x-auto py-1.5">
          {sections.map((sec, i) => (
            <button
              key={sec.name + sec.first}
              type="button"
              onClick={() => setIdx(sec.first)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded px-3 py-1.5 text-[12px] font-bold uppercase tracking-wide",
                i === secIdx ? "bg-white text-[#091953]" : "text-white/80 hover:bg-white/10 hover:text-white"
              )}
            >
              {sec.name}
            </button>
          ))}
        </div>
        <button type="button" className="shrink-0 rounded bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-white/20 lg:hidden" onClick={() => setPaletteOpen(true)} aria-label="Open question palette">
          <Grid3x3 className="mr-1 inline h-3.5 w-3.5" /> Questions
        </button>
      </div>

      {dark ? (
        <p className="shrink-0 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-center text-[11.5px] text-slate-600">
          Dark mode is for practice. The real NTA screen is bright, so take a few mocks in light mode before the exam.
        </p>
      ) : null}

      {/* Body: question (scrolls) + palette (fixed width) */}
      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1 overflow-y-auto">
          <Watermark text={watermark} dark={dark} />
          <div key={q.id} className="relative z-10 mx-auto max-w-4xl px-4 py-4 sm:px-6">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 pb-2">
              <span className="text-[15px] font-bold text-slate-900">Question {idx + 1}:</span>
              <span className="text-[12px] text-slate-500">{qtypeLabel(q.qtype)}</span>
              {rule ? (
                <span className="ml-auto text-[12px] text-slate-500">
                  Marks: <span className="font-semibold text-green-700">+{rule.correct}</span> / <span className="font-semibold text-red-600">{rule.wrong}</span>
                </span>
              ) : null}
            </div>
            <div className="select-none" onCopy={(e) => e.preventDefault()}>
              <Html html={q.statementHtml} className="text-[15.5px]" />
              {q.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={q.image_url} alt="Question figure" className="mt-4 max-h-80 max-w-full rounded border border-slate-200 bg-[var(--nta-surface)] object-contain" />
              ) : null}
            </div>
            <div className="mt-5">
                {q.qtype === "numerical" ? (
                  <NumericPad value={response.numeric ?? ""} disabled={submitting} onChange={(v) => updateResponse(v ? { numeric: v } : {})} />
                ) : (
                  <NtaOptions qtype={q.qtype} options={q.options} value={response} disabled={submitting} onChange={updateResponse} />
                )}
            </div>
          </div>
        </main>
        <aside className="hidden w-[300px] shrink-0 border-l border-slate-200 bg-slate-50 p-3 lg:block xl:w-[330px]">{palette}</aside>
      </div>

      {/* NTA action bar: two rows that wrap instead of overlapping */}
      <footer className="shrink-0 border-t border-slate-200 bg-slate-100 px-2 py-2 sm:px-4">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button type="button" className="nta-btn bg-[#2e9e47] text-white hover:bg-[#278a3d]" disabled={submitting} onClick={() => commit(answeredNow ? "answered" : "not_answered", 1)}>
            Save &amp; Next
          </button>
          <button type="button" className="nta-btn bg-[#f0952b] text-white hover:bg-[#de8420]" disabled={submitting || !answeredNow} title={answeredNow ? undefined : "Choose an answer first"} onClick={() => commit("answered_marked", 1)}>
            <span className="sm:hidden">Save &amp; Mark</span><span className="hidden sm:inline">Save &amp; Mark for Review</span>
          </button>
          <button type="button" className="nta-btn border border-slate-300 bg-[var(--nta-surface)] text-slate-800 hover:bg-slate-50" disabled={submitting || !answeredNow} onClick={() => { updateResponse({}); commit("not_answered", 0); }}>
            Clear Response
          </button>
          <button type="button" className="nta-btn bg-[#2f6fb5] text-white hover:bg-[#285f9c]" disabled={submitting} onClick={() => commit(answeredNow ? "answered_marked" : "marked", 1)}>
            <span className="sm:hidden">Mark &amp; Next</span><span className="hidden sm:inline">Mark for Review &amp; Next</span>
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" className="nta-btn border border-slate-300 bg-[var(--nta-surface)] text-slate-800 hover:bg-slate-50" onClick={() => go(idx - 1)} disabled={idx === 0}>
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          <button type="button" className="nta-btn border border-slate-300 bg-[var(--nta-surface)] text-slate-800 hover:bg-slate-50" onClick={() => go(idx + 1)} disabled={idx === questions.length - 1}>
            Next <ChevronRight className="h-4 w-4" />
          </button>
          <button type="button" className="nta-btn ml-auto bg-[#2e9e47] px-6 text-white hover:bg-[#278a3d]" onClick={() => setConfirm(true)} disabled={submitting}>
            Submit
          </button>
        </div>
      </footer>

      {/* Mobile palette */}
      {paletteOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/40" aria-label="Close palette" onClick={() => setPaletteOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 max-h-[85dvh] rounded-t-2xl bg-[var(--nta-surface)] p-4 shadow-2xl animate-rise">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold text-slate-900">Question palette</p>
              <button type="button" onClick={() => setPaletteOpen(false)} aria-label="Close" className="rounded p-1 text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="h-[68dvh]">{palette}</div>
          </div>
        </div>
      ) : null}

      {/* Confirm submit */}
      {confirm || submitting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 animate-fade" />
          <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="relative w-full max-w-md rounded-lg bg-[var(--nta-surface)] p-6 text-slate-800 shadow-2xl animate-rise">
            {submitting ? (
              <div className="py-6 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#2f6fb5]" />
                <p className="mt-3 font-semibold">Submitting your test…</p>
                <p className="mt-1 text-sm text-slate-500">Please keep this page open.</p>
              </div>
            ) : (
              <>
                <h2 id="submit-title" className="text-lg font-bold text-slate-900">Submit this test?</h2>
                <p className="mt-1 text-sm text-slate-500">You can&apos;t change answers after submitting.</p>
                <table className="mt-4 w-full border border-slate-200 text-sm">
                  <tbody>
                    {(
                      [
                        ["answered", "Answered", counts.answered],
                        ["not_answered", "Not answered", counts.not_answered],
                        ["not_visited", "Not visited", counts.not_visited],
                        ["marked", "Marked for review", counts.marked],
                        ["answered_marked", "Answered & marked (will be evaluated)", counts.answered_marked],
                      ] as [QState, string, number][]
                    ).map(([st, k, v]) => (
                      <tr key={k} className="border-b border-slate-200 last:border-0">
                        <td className="px-3 py-2"><span className="flex items-center gap-2"><StateChip state={st} small>{v}</StateChip>{k}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {counts.marked + counts.answered_marked > 0 ? (
                  <p className="mt-3 flex items-start gap-2 text-xs text-amber-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Answers marked for review are still evaluated if an option is selected.
                  </p>
                ) : null}
                <div className="mt-6 flex justify-end gap-2">
                  <button type="button" className="nta-btn border border-slate-300 bg-[var(--nta-surface)] text-slate-800 hover:bg-slate-50" onClick={() => setConfirm(false)}>Keep working</button>
                  <button type="button" className="nta-btn bg-[#2e9e47] text-white hover:bg-[#278a3d]" onClick={() => doSubmit(false)}>Submit test</button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
