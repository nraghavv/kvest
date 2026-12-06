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
    <nav className="scrollbar-thin flex gap-2 overflow-x-auto py-1">
      {items.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined} className={cn("choice choice-sm")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
