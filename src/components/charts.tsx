"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useCssColors } from "@/lib/theme";

// Chart palette comes from the active theme (resolved to real colours for recharts).
const PALETTE = { c1: "--chart-1", track: "--chart-track", c2: "--chart-2", ok: "--success", warn: "--warning", bad: "--danger" } as const;

const axis = { stroke: "currentColor", tick: { fill: "currentColor", fontSize: 11 }, tickLine: false, axisLine: false } as const;

function TooltipBox({ active, payload, label, suffix = "" }: { active?: boolean; payload?: { name: string; value: number; color?: string }[]; label?: string; suffix?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-ink-500 bg-ink-850 px-3 py-2 text-xs text-fg shadow-lg">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-mono text-fg">{p.value}{suffix}</span>
        </p>
      ))}
    </div>
  );
}

function Frame({ height = 240, children }: { height?: number; children: React.ReactElement }) {
  return (
    <div className="text-subtle" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

export function AccuracyTrendChart({ data }: { data: { label: string; accuracy: number; attempted: number }[] }) {
  const { c1: VIOLET } = useCssColors(PALETTE);
  return (
    <Frame>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
        <XAxis dataKey="label" {...axis} />
        <YAxis domain={[0, 100]} {...axis} tickFormatter={(v) => `${v}%`} />
        <Tooltip content={<TooltipBox suffix="%" />} cursor={{ stroke: VIOLET, strokeOpacity: 0.3 }} />
        <Line type="monotone" dataKey="accuracy" name="Accuracy" stroke={VIOLET} strokeWidth={2.5} dot={{ r: 3, fill: VIOLET }} activeDot={{ r: 5 }} />
      </LineChart>
    </Frame>
  );
}

export function ScoreProgressChart({ data }: { data: { label: string; percent: number }[] }) {
  const { c2: BLUE } = useCssColors(PALETTE);
  return (
    <Frame>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...axis} tickFormatter={(v) => `${v}%`} />
        <Tooltip content={<TooltipBox suffix="%" />} cursor={{ stroke: BLUE, strokeOpacity: 0.3 }} />
        <Line type="monotone" dataKey="percent" name="Score" stroke={BLUE} strokeWidth={2.5} dot={{ r: 3, fill: BLUE }} />
      </LineChart>
    </Frame>
  );
}

export function AccuracyBarChart({ data, height = 240 }: { data: { label: string; accuracy: number; attempted: number }[]; height?: number }) {
  const p = useCssColors(PALETTE);
  const color = (v: number) => (v >= 70 ? p.ok : v >= 45 ? p.warn : p.bad);
  return (
    <Frame height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
        <XAxis dataKey="label" {...axis} interval={0} />
        <YAxis domain={[0, 100]} {...axis} tickFormatter={(v) => `${v}%`} />
        <Tooltip content={<TooltipBox suffix="%" />} cursor={{ fill: "currentColor", fillOpacity: 0.06 }} />
        <Bar dataKey="accuracy" name="Accuracy" radius={[6, 6, 0, 0]} maxBarSize={48}>
          {data.map((d) => <Cell key={d.label} fill={color(d.accuracy)} />)}
        </Bar>
      </BarChart>
    </Frame>
  );
}

export function ActivityChart({ data }: { data: { label: string; attempted: number; correct: number }[] }) {
  const { c1: VIOLET, track: LAVENDER } = useCssColors(PALETTE);
  return (
    <Frame height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
        <XAxis dataKey="label" {...axis} interval="preserveStartEnd" />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: "currentColor", fillOpacity: 0.06 }} />
        <Bar dataKey="attempted" name="Attempted" fill={LAVENDER} radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="correct" name="Correct" fill={VIOLET} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </Frame>
  );
}
