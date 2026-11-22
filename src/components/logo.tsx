import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("h-7 w-7", className)}>
      <rect width="64" height="64" rx="16" fill="var(--primary)" />
      <path d="M20 15v34" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <path d="M22 34 41 17" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <path d="M29 30l13 17" stroke="#c4b5fd" strokeWidth="7" strokeLinecap="round" />
      <circle cx="46" cy="47" r="4.5" fill="#c4b5fd" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2 font-semibold tracking-tight", className)} aria-label="Kvest home">
      <LogoMark className="transition-transform duration-300 group-hover:-rotate-6" />
      <span className="text-[17px]">kvest</span>
    </Link>
  );
}
