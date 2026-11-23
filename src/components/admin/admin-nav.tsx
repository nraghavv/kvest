"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  ["/admin/questions", "Questions"],
  ["/admin/syllabus", "Syllabus"],
  ["/admin/import", "CSV import"],
  ["/admin/mocks", "Mocks & publishing"],
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="scrollbar-thin flex gap-1 overflow-x-auto">
      {items.map(([href, label]) => (
        <Link key={href} href={href} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm", path.startsWith(href) ? "bg-surface-2 font-medium text-fg" : "text-muted hover:text-fg")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
