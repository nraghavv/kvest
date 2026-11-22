import { renderMath } from "@/lib/render-math";
import { cn } from "@/lib/utils";

export function MathText({ text, className, as: Tag = "div" }: { text: string; className?: string; as?: "div" | "span" }) {
  return <Tag className={cn("qtext", className)} dangerouslySetInnerHTML={{ __html: renderMath(text) }} />;
}
