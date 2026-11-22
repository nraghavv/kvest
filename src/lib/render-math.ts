import katex from "katex";

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function renderText(s: string) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

/**
 * Render question text containing LaTeX ($...$ inline, $$...$$ display) to safe HTML.
 * Plain text is HTML-escaped; LaTeX goes through KaTeX with trust disabled.
 */
export function renderMath(input: string): string {
  if (!input) return "";
  const out: string[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\$((?:\\\$|[^$])+?)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    out.push(renderText(input.slice(last, m.index)));
    const display = m[1] !== undefined;
    const tex = (display ? m[1] : m[2]).trim();
    try {
      out.push(katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false, strict: "ignore", output: "html" }));
    } catch {
      out.push(`<code>${escapeHtml(tex)}</code>`);
    }
    last = m.index + m[0].length;
  }
  out.push(renderText(input.slice(last)));
  return out.join("");
}
