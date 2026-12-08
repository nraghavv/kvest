"use client";

import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Decorative art for the cinematic themes. Pure SVG/CSS: no images, no extra requests.
 * Everything here is aria-hidden and pointer-events-none.
 */

/** Full-page backdrop behind the app shell. */
export function ThemeBackdrop() {
  const [theme] = useTheme();
  if (theme === "emerald") return <EmeraldBackdrop />;
  if (theme === "dusk") return <DuskBackdrop />;
  return null;
}

function EmeraldBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(55%_45%_at_0%_100%,rgba(52,185,138,0.22),transparent_70%),radial-gradient(40%_35%_at_100%_0%,rgba(94,224,168,0.08),transparent_70%)]" />
      {/* drifting smoke */}
      <svg className="theme-drift absolute -bottom-10 -left-[10%] h-[46vh] w-[130%] opacity-70" viewBox="0 0 1400 400" preserveAspectRatio="none">
        <defs>
          <linearGradient id="em-smoke" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5ee0a8" stopOpacity="0" />
            <stop offset="0.55" stopColor="#34b98a" stopOpacity="0.16" />
            <stop offset="1" stopColor="#1d7a5c" stopOpacity="0.32" />
          </linearGradient>
          <filter id="em-blur"><feGaussianBlur stdDeviation="18" /></filter>
        </defs>
        <path filter="url(#em-blur)" fill="url(#em-smoke)" d="M0 260 C 180 170 320 300 520 220 S 860 120 1040 210 S 1300 260 1400 190 L1400 400 L0 400 Z" />
        <path filter="url(#em-blur)" fill="url(#em-smoke)" opacity="0.7" d="M0 320 C 240 250 420 360 640 290 S 980 230 1180 300 S 1360 330 1400 300 L1400 400 L0 400 Z" />
      </svg>
      <svg className="absolute bottom-0 left-0 h-[38vh] w-[min(520px,60vw)] opacity-60" viewBox="0 0 520 380" preserveAspectRatio="none">
        <path d="M0 380 L0 150 C 120 210 210 330 520 380 Z" fill="#34b98a" fillOpacity="0.1" />
        <path d="M0 380 L0 230 C 140 270 250 350 440 380 Z" fill="#5ee0a8" fillOpacity="0.08" />
      </svg>
      {/* rising sparks */}
      {[8, 19, 31, 46, 63, 77, 88].map((x, i) => (
        <span
          key={x}
          className="theme-spark absolute bottom-0 size-1 rounded-full bg-[#7ff0bd]"
          style={{ left: `${x}%`, animationDelay: `${i * 1.7}s`, animationDuration: `${11 + (i % 3) * 3}s` }}
        />
      ))}
    </div>
  );
}

function DuskBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(45%_38%_at_82%_0%,rgba(242,120,60,0.34),transparent_72%),radial-gradient(50%_40%_at_0%_100%,rgba(160,40,20,0.22),transparent_70%)]" />
      <svg
        className="absolute right-0 top-0 h-[190px] w-[min(640px,70vw)] opacity-45 sm:opacity-100 [mask-image:linear-gradient(to_left,black_45%,transparent),linear-gradient(to_bottom,black_55%,transparent)] [mask-composite:intersect]"
        viewBox="0 0 1000 300"
        preserveAspectRatio="xMaxYMax slice"
      >
        <defs>
          <radialGradient id="dk-sun" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffd49a" stopOpacity="0.95" />
            <stop offset="0.35" stopColor="#f59a4a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#f2783c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="dk-far" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5a2216" />
            <stop offset="1" stopColor="#2a120d" />
          </linearGradient>
          <linearGradient id="dk-near" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#2a140f" />
            <stop offset="1" stopColor="#140c0a" />
          </linearGradient>
        </defs>
        <circle cx="690" cy="205" r="170" fill="url(#dk-sun)" />
        {/* far skyline */}
        <path
          fill="url(#dk-far)"
          opacity="0.85"
          d="M300 300 V215 h30 v-30 h22 v30 h18 v-55 h26 v55 h20 v-24 h30 v-40 h8 v-22 h6 v22 h8 v40 h24 v40 h26 v-70 h34 v70 h20 v-36 h28 v-30 h18 v30 h16 v50 h30 v-85 h10 v-30 h4 v30 h10 v85 h22 v-44 h30 v44 h24 v-62 h28 v62 h20 v-30 h40 v-25 h20 v55 h30 V300 Z"
        />
        {/* near skyline */}
        <path
          fill="url(#dk-near)"
          d="M380 300 V255 h40 v-30 h30 v30 h22 v-48 h36 v48 h26 v-20 h34 v-58 h14 v-16 h8 v16 h14 v58 h30 v38 h30 v-66 h44 v66 h26 v-28 h38 v-44 h26 v72 h34 v-34 h40 v-46 h30 v80 h30 V300 Z"
        />
        {[
          [500, 222], [506, 236], [604, 214], [612, 228], [604, 242], [700, 250], [742, 246], [830, 238], [838, 252], [928, 236], [920, 250],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="3" height="4" fill="#f7c26c" opacity="0.7" />
        ))}
      </svg>
    </div>
  );
}

/** Light sheen inside the dashboard hero card. */
export function HeroSheen() {
  const [theme] = useTheme();
  if (theme === "emerald")
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(118deg,transparent_52%,rgba(94,224,168,0.16)_68%,rgba(94,224,168,0.04)_80%,transparent_90%)]" />
        <svg className="absolute -bottom-2 right-0 h-2/3 w-1/2" viewBox="0 0 300 200" preserveAspectRatio="none">
          <path d="M300 0 C 230 80 160 150 40 200 L300 200 Z" fill="#5ee0a8" fillOpacity="0.1" />
          <path d="M300 60 C 250 120 190 170 120 200 L300 200 Z" fill="#5ee0a8" fillOpacity="0.12" />
        </svg>
      </div>
    );
  if (theme === "dusk")
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(120deg,transparent_50%,rgba(242,140,70,0.2)_70%,rgba(242,176,74,0.06)_82%,transparent_92%)]" />
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-[radial-gradient(circle,rgba(255,196,120,0.35),transparent_65%)]" />
      </div>
    );
  return null;
}

/** Theme mascot + tagline shown beside the dashboard greeting. */
export function ThemeMascot({ className }: { className?: string }) {
  const [theme] = useTheme();
  if (theme === "emerald") return <Wisp className={className} />;
  if (theme === "dusk") return <RooftopCat className={className} />;
  return null;
}

export function ThemeTagline() {
  const [theme] = useTheme();
  const line = theme === "emerald" ? "Calm in the storm. Sharp in the exam." : theme === "dusk" ? "Every attempt is a brand new start." : null;
  return line ? <p className="mt-1.5 text-[14px] text-muted">{line}</p> : null;
}

/** Wisp: a small glowing spirit that keeps you company in Emerald Storm. */
function Wisp({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={cn("theme-bob h-24 w-24 overflow-visible", className)}>
      <defs>
        <radialGradient id="wisp-glow" cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor="#7ff0bd" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7ff0bd" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wisp-body" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d5f5e9" />
          <stop offset="0.45" stopColor="#7ff0bd" />
          <stop offset="1" stopColor="#2fae82" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="112" rx="22" ry="4" fill="#5ee0a8" opacity="0.18" />
      <circle cx="60" cy="62" r="52" fill="url(#wisp-glow)" />
      {/* flame-shaped body */}
      <path d="M60 14 C 66 30 86 40 86 66 C 86 86 74 98 60 98 C 46 98 34 86 34 66 C 34 52 42 46 46 36 C 48 46 54 48 56 44 C 58 36 56 24 60 14 Z" fill="url(#wisp-body)" />
      <path d="M60 30 C 63 40 76 48 76 66 C 76 80 68 88 60 88" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
      {/* face */}
      <ellipse cx="51" cy="66" rx="4.2" ry="5.6" fill="#06231b" />
      <ellipse cx="69" cy="66" rx="4.2" ry="5.6" fill="#06231b" />
      <circle cx="52.4" cy="64" r="1.5" fill="#fff" />
      <circle cx="70.4" cy="64" r="1.5" fill="#fff" />
      <path d="M55 76 Q60 80 65 76" fill="none" stroke="#06231b" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="45" cy="74" rx="3.4" ry="2" fill="#2fae82" opacity="0.5" />
      <ellipse cx="75" cy="74" rx="3.4" ry="2" fill="#2fae82" opacity="0.5" />
      {/* tiny sparks */}
      <circle cx="94" cy="34" r="2.2" fill="#d5f5e9" className="theme-twinkle" />
      <circle cx="24" cy="44" r="1.6" fill="#7ff0bd" className="theme-twinkle [animation-delay:1.2s]" />
      <circle cx="98" cy="78" r="1.4" fill="#7ff0bd" className="theme-twinkle [animation-delay:0.6s]" />
    </svg>
  );
}

/** Rooftop cat watching the sunset in Crimson Dusk. */
function RooftopCat({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 140 120" className={cn("h-24 w-28 overflow-visible", className)}>
      <defs>
        <radialGradient id="cat-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd49a" />
          <stop offset="0.6" stopColor="#f59a4a" stopOpacity="0.85" />
          <stop offset="1" stopColor="#f2783c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="86" cy="62" r="44" fill="url(#cat-sun)" opacity="0.9" />
      {/* rooftop ledge */}
      <rect x="8" y="96" width="124" height="10" rx="2" fill="#3a1a12" />
      <rect x="14" y="106" width="112" height="14" fill="#24110c" />
      {/* cat (sitting, facing the sun) */}
      <g fill="#140b09">
        <path d="M44 96 C 40 80 42 64 52 56 C 50 50 50 44 52 38 L 58 46 C 62 44 68 44 72 46 L 78 38 C 80 44 80 50 78 56 C 88 64 90 80 86 96 Z" />
        <path d="M84 92 C 100 92 108 84 106 74 C 105 68 100 66 98 70 C 102 72 102 82 90 86 Z" />
      </g>
      <ellipse cx="59" cy="56" rx="2.6" ry="2" fill="#f7c26c" className="theme-twinkle" />
      <ellipse cx="71" cy="56" rx="2.6" ry="2" fill="#f7c26c" className="theme-twinkle" />
      <path d="M52 92 h10 M68 92 h10" stroke="#2a140f" strokeWidth="2" strokeLinecap="round" />
      {/* a couple of birds */}
      <path d="M112 30 q4 -4 8 0 q4 -4 8 0" fill="none" stroke="#3a1a12" strokeWidth="2" strokeLinecap="round" />
      <path d="M100 18 q3 -3 6 0 q3 -3 6 0" fill="none" stroke="#3a1a12" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
