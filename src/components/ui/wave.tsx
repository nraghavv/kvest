import { cn } from "@/lib/utils";

/** Horizontal progress: a wavy active segment, a small gap, then a flat track. */
export function WavyProgress({
  value,
  className,
  color = "var(--inf)",
  track = "var(--chart-track)",
  waves = 9,
}: {
  value: number;
  className?: string;
  color?: string;
  track?: string;
  waves?: number;
}) {
  const W = 300;
  const H = 12;
  const v = Math.max(0, Math.min(100, value));
  const end = (v / 100) * W;
  const amp = 3.2;
  const pts: string[] = [];
  for (let x = 2; x <= Math.max(2, end); x += 2) {
    const y = H / 2 + Math.sin((x / W) * waves * 2 * Math.PI) * amp;
    pts.push(`${x === 2 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(2)}`);
  }
  const gap = v > 0 && v < 100 ? 8 : 0;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn("block h-3 w-full overflow-visible", className)}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {v < 100 ? (
        <line x1={Math.min(W - 2, end + gap)} y1={H / 2} x2={W - 2} y2={H / 2} style={{ stroke: track }} strokeWidth={4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ) : null}
      {v > 0 ? <path d={pts.join(" ")} fill="none" style={{ stroke: color }} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}

/** Circular progress whose active arc is wavy, like a Material 3 expressive indicator. */
export function WavyRing({
  value,
  size = 168,
  color = "var(--inf)",
  track = "var(--chart-track)",
  children,
  className,
}: {
  value: number;
  size?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  const c = size / 2;
  const R = size / 2 - 12;
  const amp = 3.5;
  const waves = 11;
  const sweep = (v / 100) * 360;
  const pts: string[] = [];
  for (let d = 0; d <= sweep; d += 1.5) {
    const t = ((d - 90) * Math.PI) / 180;
    const r = R + Math.sin((d / 360) * waves * 2 * Math.PI) * amp;
    pts.push(`${d === 0 ? "M" : "L"}${(c + r * Math.cos(t)).toFixed(2)} ${(c + r * Math.sin(t)).toFixed(2)}`);
  }
  // flat track for the remainder, leaving a small gap on both sides
  const gapDeg = v > 0 && v < 100 ? 10 : 0;
  const a0 = ((sweep + gapDeg - 90) * Math.PI) / 180;
  const a1 = ((360 - gapDeg - 90) * Math.PI) / 180;
  const large = 360 - sweep - gapDeg * 2 > 180 ? 1 : 0;
  const trackPath =
    v === 0
      ? null
      : `M${(c + R * Math.cos(a0)).toFixed(2)} ${(c + R * Math.sin(a0)).toFixed(2)} A${R} ${R} 0 ${large} 1 ${(c + R * Math.cos(a1)).toFixed(2)} ${(c + R * Math.sin(a1)).toFixed(2)}`;
  return (
    <div className={cn("relative grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
        {v === 0 ? <circle cx={c} cy={c} r={R} fill="none" style={{ stroke: track }} strokeWidth={10} /> : null}
        {trackPath && v < 100 ? <path d={trackPath} fill="none" style={{ stroke: track }} strokeWidth={10} strokeLinecap="round" /> : null}
        {v > 0 ? <path d={pts.join(" ")} fill="none" style={{ stroke: color }} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
