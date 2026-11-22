import { cn } from "@/lib/utils";

/** Renders HTML that was produced by renderMath() on the server. */
export function Html({ html, className, inline }: { html: string; className?: string; inline?: boolean }) {
  const Tag = inline ? "span" : "div";
  return <Tag className={cn("qtext", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
