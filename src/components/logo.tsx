import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("h-8 w-8", className)}>
      <rect width="64" height="64" rx="18" style={{ fill: "var(--logo-bg, #091953)" }} />
      <rect x="1" y="1" width="62" height="62" rx="17" fill="none" style={{ stroke: "var(--logo-accent, #5B7BFF)" }} strokeOpacity=".3" strokeWidth="2" />
      <path d="M20 15v34" stroke="#EEF1FB" strokeWidth="7" strokeLinecap="round" />
      <path d="M22 34 41 17" stroke="#EEF1FB" strokeWidth="7" strokeLinecap="round" />
      <path d="M29 30l13 17" style={{ stroke: "var(--logo-accent, #CE172C)" }} strokeWidth="7" strokeLinecap="round" />
      <circle cx="46" cy="47" r="4.5" style={{ fill: "var(--logo-accent, #CE172C)" }} />
    </svg>
  );
}

/** Kvest lockup: mark + wordmark (+ tagline unless compact), styled like Quanta's brand lockup. */
export function Logo({ href = "/", className, compact }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Kvest home">
      <LogoMark className={cn("transition-transform duration-500 [transition-timing-function:var(--ease-ink)] group-hover:-rotate-6", compact && "h-7 w-7")} />
      <span className="flex flex-col leading-none">
        <span className={cn("font-display font-extrabold tracking-[-0.03em] text-white", compact ? "text-[18px]" : "text-[21px]")}>
          kvest<span className="text-inf">.</span>
        </span>
        {!compact && <span className="mt-1 whitespace-nowrap text-[7px] font-semibold tracking-[0.19em] text-paper/70">JEE · NEET · FREE FOREVER</span>}
      </span>
    </Link>
  );
}
