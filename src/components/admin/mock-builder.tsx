"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Flame, Plus, Search, Shuffle, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError, FormSuccess, Input, Select } from "@/components/ui/form";
import { Badge, difficultyTone } from "@/components/ui/misc";
import type { AdminSyllabus } from "@/lib/admin";
import { requestRebuild } from "@/lib/admin";
import { EXAMS, examFamily, qtypeLabel } from "@/lib/exams";
import {
  autoPick, computeHotness, hotLabel, isPyq, orderPicks, QTYPE_ORDER,
  type BQ, type MockPick, type PlanRow,
} from "@/lib/mock-builder";
import { questionDetail, saveMock, type DbTemplate, type OfficialMock } from "@/lib/mock-builder-data";
import { renderMath } from "@/lib/render-math";
import type { Difficulty, ExamCode, QType } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const PAGE = 40;

function HotBadge({ score }: { score: number }) {
  const tone = score >= 70 ? "danger" : score >= 40 ? "warning" : "neutral";
  return <Badge tone={tone} title={`Hotness ${score}/100`}><Flame className="h-3 w-3" />{score}</Badge>;
}

function QuestionPreview({ id }: { id: string }) {
  const { data, error } = useAsync(() => questionDetail(id), [id]);
  if (error) return <p className="text-xs text-danger">{error}</p>;
  if (!data) return <p className="text-xs text-muted">Loading…</p>;
  const correct = data.answer?.correct_options ?? [];
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-surface-2 p-3 text-sm">
      <div className="leading-relaxed" dangerouslySetInnerHTML={{ __html: renderMath(data.statement) }} />
      {data.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.image_url} alt="Question figure" className="max-h-56 rounded border border-line bg-white" />
      ) : null}
      {data.options.length ? (
        <ul className="space-y-1">
          {data.options.map((o) => (
            <li key={o.label} className={cn("flex gap-2 rounded px-2 py-1", correct.includes(o.label) && "bg-success-soft")}>
              <span className="font-mono text-xs text-muted">{o.label}.</span>
              <span dangerouslySetInnerHTML={{ __html: renderMath(o.body) }} />
            </li>
          ))}
        </ul>
      ) : data.answer?.numeric_value != null ? (
        <p className="text-xs text-success">Answer: {String(data.answer.numeric_value)}{Number(data.answer.numeric_tolerance) ? ` ± ${data.answer.numeric_tolerance}` : ""}</p>
      ) : null}
      {data.source ? <p className="text-xs text-subtle">{data.source}</p> : null}
    </div>
  );
}

function QuestionRow({
  q, hot, chapterName, action, expanded, onToggle, extra,
}: {
  q: BQ; hot: number; chapterName: string; action: React.ReactNode; expanded: boolean; onToggle: () => void; extra?: React.ReactNode;
}) {
  return (
    <li className="px-3 py-2.5">
      <div className="flex items-start gap-2">
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] text-subtle">{q.code}</span>
            <HotBadge score={hot} />
            <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
            <Badge>{q.qtype === "numerical" ? "Numerical" : q.qtype === "multiple" ? "Multi" : "Single"}</Badge>
            {isPyq(q) ? <Badge tone="primary">PYQ{q.year ? ` ${q.year}` : ""}</Badge> : q.isSample ? <Badge>Sample</Badge> : null}
            {q.status !== "published" ? <Badge tone="warning">{q.status}</Badge> : !q.live ? <Badge tone="warning">not on site yet</Badge> : null}
            {q.used ? <Badge tone="blue">in {q.used} mock{q.used > 1 ? "s" : ""}</Badge> : null}
          </div>
          <p className="mt-1 line-clamp-2 text-sm">{q.snippet || "—"}</p>
          <p className="text-xs text-muted">{chapterName}</p>
        </button>
        <div className="flex shrink-0 items-center gap-1">{extra}{action}</div>
      </div>
      {expanded ? <QuestionPreview id={q.id} /> : null}
    </li>
  );
}

export interface BuilderProps {
  bank: BQ[];
  syllabus: AdminSyllabus[];
  templates: DbTemplate[];
  initial?: { mock: OfficialMock; picks: MockPick[]; attempted: boolean };
}

export function MockBuilder({ bank, syllabus, templates, initial }: BuilderProps) {
  const hot = useMemo(() => computeHotness(bank), [bank]);
  const byId = useMemo(() => new Map(bank.map((q) => [q.id, q])), [bank]);
  const chapterName = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of syllabus) for (const c of s.chapters) m.set(c.id, `${s.name} · ${c.name}`);
    return m;
  }, [syllabus]);

  // ---- mock settings
  const m0 = initial?.mock;
  const [exam, setExam] = useState<ExamCode>(m0?.exam ?? "jee_main");
  const examTemplates = templates.filter((t) => t.exam === exam);
  const [templateId, setTemplateId] = useState<string>(m0?.template_id ?? examTemplates[0]?.id ?? "");
  const template = templates.find((t) => t.id === templateId && t.exam === exam) ?? examTemplates[0];
  const [title, setTitle] = useState(m0?.title ?? "");
  const [kind, setKind] = useState(m0?.kind ?? "full");
  const [duration, setDuration] = useState<number>(m0?.duration_minutes ?? template?.duration_minutes ?? 180);
  const [description, setDescription] = useState(m0?.description ?? "");
  const [picks, setPicksRaw] = useState<MockPick[]>(initial?.picks ?? []);
  const [locked, setLocked] = useState(!!initial?.attempted);

  const family = examFamily(exam);
  const subjects = syllabus.filter((s) => s.family === family);
  const subjectBySlug = new Map(subjects.map((s) => [s.slug, s]));
  const sectionOrder = useMemo(() => {
    const fromTpl = (template?.sections ?? []).map((s) => subjectBySlug.get(s.subject)?.name).filter(Boolean) as string[];
    return [...fromTpl, ...subjects.map((s) => s.name).filter((n) => !fromTpl.includes(n))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, family, syllabus]);
  const setPicks = (p: MockPick[]) => setPicksRaw(orderPicks(p, byId, sectionOrder));
  const picked = useMemo(() => new Set(picks.map((p) => p.id)), [picks]);
  const sectionOf = (q: BQ) => subjects.find((s) => s.id === q.subjectId)?.name ?? "Section";

  // pool for this exam
  const pool = useMemo(() => bank.filter((q) => q.exams.includes(exam) && subjects.some((s) => s.id === q.subjectId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bank, exam, family]);

  // ---- tabs
  const [tab, setTab] = useState<"pick" | "auto">(initial ? "pick" : "auto");
  const [open, setOpen] = useState<string | null>(null);

  // ---- manual picker filters
  const [fSubject, setFSubject] = useState("");
  const [fChapter, setFChapter] = useState("");
  const [fDiff, setFDiff] = useState("");
  const [fType, setFType] = useState("");
  const [fSource, setFSource] = useState<"all" | "pyq" | "nonpyq">("pyq");
  const [fYear, setFYear] = useState("");
  const [fStatus, setFStatus] = useState<"published" | "all">("published");
  const [fUnused, setFUnused] = useState(false);
  const [fText, setFText] = useState("");
  const [sort, setSort] = useState<"hot" | "year" | "code">("hot");
  const [shown, setShown] = useState(PAGE);
  const years = useMemo(() => [...new Set(pool.map((q) => q.year).filter((y): y is number => y != null))].sort((a, b) => b - a), [pool]);
  const filtered = useMemo(() => {
    const t = fText.trim().toLowerCase();
    const list = pool.filter((q) =>
      (!fSubject || q.subjectId === fSubject) && (!fChapter || q.chapterId === fChapter) &&
      (!fDiff || q.difficulty === fDiff) && (!fType || q.qtype === fType) &&
      (fSource === "all" || (fSource === "pyq") === isPyq(q)) && (!fYear || String(q.year) === fYear) &&
      (fStatus === "all" || q.status === "published") && (!fUnused || q.used === 0) &&
      (!t || q.code.toLowerCase().includes(t) || q.snippet.toLowerCase().includes(t) || (q.source ?? "").toLowerCase().includes(t)));
    const h = (q: BQ) => hot.question.get(q.id) ?? 0;
    list.sort((a, b) => sort === "hot" ? h(b) - h(a) : sort === "year" ? (b.year ?? 0) - (a.year ?? 0) : a.code.localeCompare(b.code));
    return list;
  }, [pool, fSubject, fChapter, fDiff, fType, fSource, fYear, fStatus, fUnused, fText, sort, hot]);

  // ---- auto plan
  const planFromTemplate = (): PlanRow[] => (template?.sections ?? []).flatMap((s) => {
    const sub = subjectBySlug.get(s.subject);
    if (!sub) return [];
    return QTYPE_ORDER.map((t) => ({ subjectId: sub.id, section: sub.name, qtype: t, count: Number(s[t] ?? 0) }));
  });
  const [plan, setPlan] = useState<PlanRow[]>(planFromTemplate);
  const [mix, setMix] = useState<Record<Difficulty, number>>({ easy: 30, medium: 50, hard: 20 });
  const [pyqOnly, setPyqOnly] = useState(true);
  const [avoidUsed, setAvoidUsed] = useState(true);
  const [autoChapters, setAutoChapters] = useState<string[]>([]);
  const [keepCurrent, setKeepCurrent] = useState(false);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  const changeExam = (e: ExamCode) => {
    setExam(e);
    const t = templates.find((x) => x.exam === e);
    setTemplateId(t?.id ?? "");
    if (t) setDuration(t.duration_minutes);
    setPicksRaw([]);
    setAutoChapters([]);
    setFSubject(""); setFChapter("");
  };
  // rebuild plan when template changes
  const [planFor, setPlanFor] = useState(template?.id);
  if (template?.id !== planFor) {
    setPlanFor(template?.id);
    setPlan(planFromTemplate());
  }

  const runAuto = () => {
    const keep = keepCurrent ? picks : [];
    const r = autoPick(pool.filter((q) => q.status === "published"), hot, {
      plan, mix, pyqOnly, avoidUsed, chapters: autoChapters, exclude: new Set(keep.map((p) => p.id)),
    });
    setPicks([...keep, ...r.picks]);
    const want = plan.reduce((a, b) => a + b.count, 0);
    setAutoMsg(r.shortfalls.length
      ? `Picked ${r.picks.length} of ${want}. Not enough questions for: ${r.shortfalls.map((s) => `${s.section} ${qtypeLabel(s.qtype).toLowerCase()} (${s.got}/${s.wanted})`).join(", ")}.${pyqOnly ? " Try turning off “PYQs only”." : ""}`
      : `Picked ${r.picks.length} questions. Review them on the right, swap any you don't like, then save.`);
  };

  // ---- per-section summary of the current list
  const summary = useMemo(() => {
    const rows = new Map<string, Record<QType, number>>();
    for (const p of picks) {
      const q = byId.get(p.id);
      if (!q) continue;
      const r = rows.get(p.section) ?? { single: 0, multiple: 0, numerical: 0 };
      r[q.qtype]++;
      rows.set(p.section, r);
    }
    return rows;
  }, [picks, byId]);
  const targets = useMemo(() => {
    const t = new Map<string, Record<QType, number>>();
    for (const s of template?.sections ?? []) {
      const sub = subjectBySlug.get(s.subject);
      if (sub) t.set(sub.name, { single: Number(s.single ?? 0), multiple: Number(s.multiple ?? 0), numerical: Number(s.numerical ?? 0) });
    }
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, family, syllabus]);
  const notPublished = picks.filter((p) => byId.get(p.id)?.status !== "published").length;
  const notLive = picks.filter((p) => byId.get(p.id)?.status === "published" && !byId.get(p.id)?.live).length;
  const diffCount = picks.reduce((a, p) => { const d = byId.get(p.id)?.difficulty; if (d) a[d]++; return a; }, { easy: 0, medium: 0, hard: 0 });
  const pyqCount = picks.filter((p) => { const q = byId.get(p.id); return q && isPyq(q); }).length;
  const avgHot = picks.length ? Math.round(picks.reduce((a, p) => a + (hot.question.get(p.id) ?? 0), 0) / picks.length) : 0;

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= picks.length || picks[i].section !== picks[j].section) return;
    if (byId.get(picks[i].id)?.qtype !== byId.get(picks[j].id)?.qtype) return;
    const next = [...picks];
    [next[i], next[j]] = [next[j], next[i]];
    setPicksRaw(next);
  };

  // ---- save
  const [savedId, setSavedId] = useState<string | null>(m0?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const save = async (publish: boolean) => {
    setSaving(true); setErr(null); setOk(null);
    try {
      let publishNow = publish;
      let note = "";
      if (publish && notLive > 0) {
        // Students load question text from the static site, so these must be rebuilt in first.
        publishNow = false;
        const r = await requestRebuild().catch((e: Error) => e.message);
        note = /requested/i.test(r)
          ? ` ${notLive} question(s) weren't on the student site yet, so I started a site rebuild. Publish the mock from the list in ~3 minutes, once the rebuild is done.`
          : ` ${notLive} question(s) aren't on the student site yet, so it stays unpublished until the site is rebuilt (${r.replace(/\.$/, "")}).`;
      }
      const id = await saveMock({
        id: savedId, title, exam, kind, template_id: template?.id ?? null, duration, description,
        published: publishNow, questions: picks,
      });
      setOk(`${publishNow ? "Saved and published — students can take it now." : "Saved (unpublished)."}${note}`);
      if (!savedId) {
        setSavedId(id);
        window.history.replaceState(null, "", `/admin/mocks/build/?id=${id}`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const sectionGroups = [...new Set(picks.map((p) => p.section))];

  return (
    <div className="space-y-6">
      {/* settings */}
      <Card><CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2"><Field label="Title" htmlFor="t"><Input id="t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. JEE Main Full Mock 1 — PYQ hot topics" /></Field></div>
          <Field label="Exam" htmlFor="ex">
            <Select id="ex" value={exam} disabled={locked} onChange={(e) => changeExam(e.target.value as ExamCode)}>
              {EXAMS.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
            </Select>
          </Field>
          <Field label="Pattern" htmlFor="tp">
            <Select id="tp" value={template?.id ?? ""} disabled={locked} onChange={(e) => { setTemplateId(e.target.value); const t = templates.find((x) => x.id === e.target.value); if (t) setDuration(t.duration_minutes); }}>
              {examTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Type" htmlFor="k">
            <Select id="k" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="full">Full length</option><option value="subject">Subject-wise</option><option value="chapter">Chapter-wise</option><option value="custom">Custom</option>
            </Select>
          </Field>
          <Field label="Duration (minutes)" htmlFor="d"><Input id="d" type="number" min={5} max={600} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field>
          <div className="sm:col-span-2"><Field label="Description (optional)" htmlFor="ds"><Input id="ds" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} /></Field></div>
        </div>
        {locked ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-warning-soft p-2 text-xs text-warning">
            <span className="flex-1">Students have already attempted this mock, so its questions are locked. You can still rename it or change the duration — or make an editable copy.</span>
            <Button type="button" size="sm" variant="secondary" onClick={() => {
              setLocked(false); setSavedId(null); setTitle(`${title} (copy)`); setOk(null); setErr(null);
              window.history.replaceState(null, "", "/admin/mocks/build/");
            }}>Duplicate as new mock</Button>
          </div>
        ) : null}
      </CardContent></Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* left: choose questions */}
        <div className={cn("space-y-4", locked && "pointer-events-none opacity-50")}>
          <div className="flex gap-1 rounded-xl border border-line bg-surface p-1">
            {([["auto", "Auto (hotness)", Sparkles], ["pick", "Pick questions", Plus]] as const).map(([k, l, Icon]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={cn("flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm", tab === k ? "bg-surface-2 font-medium" : "text-muted hover:text-fg")}>
                <Icon className="h-4 w-4" />{l}
              </button>
            ))}
          </div>

          {tab === "auto" ? (
            <Card><CardContent className="space-y-4">
              <p className="text-sm text-muted">
                Picks questions using <strong className="text-fg">hotness</strong>: chapters and topics that appear more often in past papers (recent years count more) get more questions.
                Inside each chapter, hotter questions are more likely, the difficulty mix is respected, and questions already used in other mocks are avoided.
              </p>
              <div>
                <p className="mb-2 text-[13px] font-medium">Questions per section</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-muted"><th className="py-1 font-normal">Section</th>{QTYPE_ORDER.map((t) => <th key={t} className="py-1 font-normal">{qtypeLabel(t)}</th>)}</tr></thead>
                    <tbody>
                      {subjects.map((s) => (
                        <tr key={s.id} className="border-t border-line">
                          <td className="py-1.5 pr-2">{s.name}</td>
                          {QTYPE_ORDER.map((t) => {
                            const row = plan.find((r) => r.subjectId === s.id && r.qtype === t);
                            const avail = pool.filter((q) => q.subjectId === s.id && q.qtype === t && q.status === "published" && (!pyqOnly || isPyq(q))).length;
                            return (
                              <td key={t} className="py-1.5 pr-2">
                                <Input type="number" min={0} max={200} className="h-8 w-20" value={row?.count ?? 0}
                                  onChange={(e) => {
                                    const count = Math.max(0, Number(e.target.value) || 0);
                                    const rest = plan.filter((r) => !(r.subjectId === s.id && r.qtype === t));
                                    setPlan([...rest, { subjectId: s.id, section: s.name, qtype: t, count }]);
                                  }} />
                                <span className={cn("text-[11px]", avail < (row?.count ?? 0) ? "text-danger" : "text-subtle")}>{avail} available</span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" className="mt-1 text-xs text-primary hover:underline dark:text-accent" onClick={() => setPlan(planFromTemplate())}>Reset to the {template?.name ?? "exam"} pattern</button>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-medium">Difficulty mix (%)</p>
                <div className="flex gap-3">
                  {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                    <label key={d} className="flex items-center gap-2 text-sm capitalize">{d}
                      <Input type="number" min={0} max={100} className="h-8 w-20" value={mix[d]} onChange={(e) => setMix({ ...mix, [d]: Math.max(0, Number(e.target.value) || 0) })} />
                    </label>
                  ))}
                </div>
              </div>

              <details className="rounded-lg border border-line p-3">
                <summary className="flex cursor-pointer items-center gap-2 text-sm"><ChevronDown className="h-4 w-4" />Only use some chapters {autoChapters.length ? <Badge tone="primary">{autoChapters.length} selected</Badge> : <span className="text-muted">(all chapters)</span>}</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {subjects.map((s) => (
                    <div key={s.id}>
                      <p className="mb-1 text-xs font-medium text-muted">{s.name}</p>
                      {s.chapters.map((c) => (
                        <label key={c.id} className="flex items-center gap-2 py-0.5 text-sm">
                          <input type="checkbox" checked={autoChapters.includes(c.id)} onChange={(e) => setAutoChapters(e.target.checked ? [...autoChapters, c.id] : autoChapters.filter((x) => x !== c.id))} />
                          <span className="flex-1">{c.name}</span>
                          <span className="text-[11px] text-subtle" title="Chapter hotness">{Math.round(100 * (hot.chapter.get(c.id) ?? 0))}</span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              </details>

              <div className="space-y-1.5 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={pyqOnly} onChange={(e) => setPyqOnly(e.target.checked)} />PYQs only</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={avoidUsed} onChange={(e) => setAvoidUsed(e.target.checked)} />Avoid questions already used in other mocks</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={keepCurrent} onChange={(e) => setKeepCurrent(e.target.checked)} />Keep the questions already in the list (fill on top)</label>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={runAuto}><Sparkles className="h-4 w-4" />{picks.length ? "Generate again" : "Generate"}</Button>
                {picks.length ? <Button type="button" variant="secondary" onClick={() => { setPicksRaw([]); setAutoMsg(null); }}><X className="h-4 w-4" />Clear list</Button> : null}
              </div>
              {autoMsg ? <p className="rounded-lg bg-surface-2 p-2 text-sm">{autoMsg}</p> : null}
            </CardContent></Card>
          ) : (
            <Card><CardContent className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
                <Input className="pl-9" placeholder="Search code, text or source (e.g. “2 Apr Shift 1”)" value={fText} onChange={(e) => { setFText(e.target.value); setShown(PAGE); }} />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Select value={fSubject} onChange={(e) => { setFSubject(e.target.value); setFChapter(""); setShown(PAGE); }}>
                  <option value="">All subjects</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
                <Select value={fChapter} onChange={(e) => { setFChapter(e.target.value); setShown(PAGE); }}>
                  <option value="">All chapters</option>
                  {subjects.filter((s) => !fSubject || s.id === fSubject).flatMap((s) => s.chapters.map((c) => <option key={c.id} value={c.id}>{fSubject ? c.name : `${s.name} · ${c.name}`}</option>))}
                </Select>
                <Select value={fSource} onChange={(e) => { setFSource(e.target.value as typeof fSource); setShown(PAGE); }}>
                  <option value="pyq">PYQs only</option><option value="all">All questions</option><option value="nonpyq">Non-PYQ only</option>
                </Select>
                <Select value={fYear} onChange={(e) => { setFYear(e.target.value); setShown(PAGE); }}>
                  <option value="">Any year</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}
                </Select>
                <Select value={fDiff} onChange={(e) => { setFDiff(e.target.value); setShown(PAGE); }}>
                  <option value="">Any difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </Select>
                <Select value={fType} onChange={(e) => { setFType(e.target.value); setShown(PAGE); }}>
                  <option value="">Any type</option>{QTYPE_ORDER.map((t) => <option key={t} value={t}>{qtypeLabel(t)}</option>)}
                </Select>
                <Select value={fStatus} onChange={(e) => { setFStatus(e.target.value as typeof fStatus); setShown(PAGE); }}>
                  <option value="published">Published only</option><option value="all">Include drafts</option>
                </Select>
                <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                  <option value="hot">Hottest first</option><option value="year">Newest year first</option><option value="code">By code</option>
                </Select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fUnused} onChange={(e) => { setFUnused(e.target.checked); setShown(PAGE); }} />Not in other mocks</label>
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{filtered.length} matching</span>
                {filtered.length ? (
                  <button type="button" className="text-primary hover:underline dark:text-accent" onClick={() => setPicks([...picks, ...filtered.slice(0, shown).filter((q) => !picked.has(q.id)).map((q) => ({ id: q.id, section: sectionOf(q) }))])}>
                    Add all {Math.min(shown, filtered.length)} shown
                  </button>
                ) : null}
              </div>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {filtered.slice(0, shown).map((q) => (
                  <QuestionRow key={q.id} q={q} hot={hot.question.get(q.id) ?? 0} chapterName={chapterName.get(q.chapterId) ?? ""}
                    expanded={open === q.id} onToggle={() => setOpen(open === q.id ? null : q.id)}
                    action={picked.has(q.id)
                      ? <Button type="button" size="sm" variant="ghost" onClick={() => setPicks(picks.filter((p) => p.id !== q.id))}>Added ✓</Button>
                      : <Button type="button" size="sm" variant="soft" onClick={() => setPicks([...picks, { id: q.id, section: sectionOf(q) }])}><Plus className="h-4 w-4" />Add</Button>} />
                ))}
                {!filtered.length ? <li className="p-4 text-sm text-muted">No questions match. {fSource === "pyq" ? "Try “All questions” — PYQs show up here after you import them." : ""}</li> : null}
              </ul>
              {filtered.length > shown ? <Button type="button" variant="secondary" size="sm" onClick={() => setShown(shown + PAGE)}>Show more</Button> : null}
            </CardContent></Card>
          )}
        </div>

        {/* right: the mock */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card><CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold">This mock · {picks.length} questions</p>
              {picks.length && !locked ? <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => setPicksRaw([])}>Clear</button> : null}
            </div>
            {picks.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-muted"><th className="font-normal">Section</th>{QTYPE_ORDER.map((t) => <th key={t} className="font-normal">{t === "numerical" ? "Num." : t === "multiple" ? "Multi" : "Single"}</th>)}</tr></thead>
                    <tbody>
                      {[...new Set([...sectionOrder.filter((s) => summary.has(s) || targets.has(s)), ...summary.keys()])].map((s) => (
                        <tr key={s} className="border-t border-line">
                          <td className="py-1">{s}</td>
                          {QTYPE_ORDER.map((t) => {
                            const have = summary.get(s)?.[t] ?? 0;
                            const want = kind === "full" ? targets.get(s)?.[t] : undefined;
                            return <td key={t} className={cn("py-1 tabular", want != null && have !== want && "text-warning")}>{have}{want != null && want > 0 ? `/${want}` : ""}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted">
                  {pyqCount} PYQs · easy {diffCount.easy} · medium {diffCount.medium} · hard {diffCount.hard} · average hotness {avgHot} ({hotLabel(avgHot)})
                </p>
              </>
            ) : <p className="text-sm text-muted">Empty. Use <strong>Auto</strong> to generate a mix, or <strong>Pick questions</strong> to choose them yourself.</p>}

            {notPublished ? <p className="rounded-lg bg-warning-soft p-2 text-xs text-warning">{notPublished} question(s) are still drafts. You can save, but you can only publish the mock after publishing those questions.</p> : null}
            {notLive ? <p className="rounded-lg bg-warning-soft p-2 text-xs text-warning">{notLive} question(s) aren&apos;t on the student site yet (added after the last rebuild). “Save &amp; publish” will start a rebuild first.</p> : null}

            {err ? <FormError message={err} /> : null}
            {ok ? <FormSuccess message={ok} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={saving || !picks.length} onClick={() => save(true)}>{saving ? "Saving…" : "Save & publish"}</Button>
              <Button type="button" variant="secondary" disabled={saving || !picks.length} onClick={() => save(false)}>Save as draft</Button>
            </div>
          </CardContent></Card>

          {picks.length ? (
            <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
              {sectionGroups.map((sec) => (
                <div key={sec}>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{sec}</p>
                  <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                    {picks.map((p, i) => {
                      if (p.section !== sec) return null;
                      const q = byId.get(p.id);
                      if (!q) return <li key={p.id} className="px-3 py-2 text-xs text-danger">Missing question {p.id}</li>;
                      return (
                        <QuestionRow key={p.id} q={q} hot={hot.question.get(q.id) ?? 0} chapterName={`Q${i + 1} · ${chapterName.get(q.chapterId) ?? ""}`}
                          expanded={open === `r-${q.id}`} onToggle={() => setOpen(open === `r-${q.id}` ? null : `r-${q.id}`)}
                          extra={locked ? null : <>
                            <button type="button" aria-label="Move up" className="rounded p-1 text-muted hover:bg-surface-2" onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></button>
                            <button type="button" aria-label="Move down" className="rounded p-1 text-muted hover:bg-surface-2" onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
                            <button type="button" aria-label="Swap for a similar question" title="Swap for a similar question" className="rounded p-1 text-muted hover:bg-surface-2" onClick={() => {
                              const alt = pool.filter((x) => x.status === "published" && x.chapterId === q.chapterId && x.qtype === q.qtype && !picked.has(x.id));
                              if (!alt.length) return;
                              const r = alt[Math.floor(Math.random() * alt.length)];
                              const next = [...picks]; next[i] = { id: r.id, section: p.section }; setPicksRaw(next);
                            }}><Shuffle className="h-3.5 w-3.5" /></button>
                          </>}
                          action={locked ? null : <button type="button" aria-label="Remove" className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => setPicks(picks.filter((x) => x.id !== p.id))}><Trash2 className="h-3.5 w-3.5" /></button>} />
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
