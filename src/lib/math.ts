import type { Concept } from "./contracts";

// Validation and rendering must agree about where a formula starts and ends.
// Match whole formulas so the space between "$x$ $y$" isn't an empty one.
export const formula =
  /(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$|(?<!\\)\$((?:[^$\n]|\n(?=(?:abla|eq|u)\b))*?)(?<!\\)\$(?![0-9])|(?<!\\)\\\[([\s\S]*?)(?<!\\)\\\]|(?<!\\)\\\(([\s\S]*?)(?<!\\)\\\)/g;
export function splitMath(text: string) {
  const parts: (string | { tex: string; display: boolean })[] = [];
  let start = 0;
  for (const match of text.matchAll(formula)) {
    if (match.index > start) parts.push(text.slice(start, match.index));
    const [, block, inline, brackets, parentheses] = match;
    // A single backslash in model JSON turns \frac into a form feed + "rac",
    // \theta into a tab + "heta", etc. Repair only recognized math commands.
    let tex = block ?? inline ?? brackets ?? parentheses;
    // Some saved AI summaries use word placeholders inside a single formula.
    // Require the integral marker to avoid rewriting ordinary bracket notation.
    if (tex.includes("[integral]")) {
      tex = tex
        .replaceAll("[integral]", "\\int ")
        .replaceAll("[dot]", "\\cdot ")
        .replaceAll("[dt]", "\\,dt");
    }
    parts.push({
      tex: tex.replace(
        /\f(?=rac\b)|\t(?=heta\b|imes\b|ext\b|an\b|o\b)|[\b](?=eta\b|egin\b|ar\b)|\r(?=ight(?:arrow)?\b|ho\b)|\n(?=abla\b|eq\b|u\b)/g,
        (control) => JSON.stringify(control).slice(1, -1),
      ),
      display: block !== undefined || brackets !== undefined,
    });
    start = match.index + match[0].length;
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

export function isProblemText(text: string) {
  return (
    !!text.trim() &&
    splitMath(text).every(
      (part) => typeof part === "string" || !!part.tex.trim(),
    )
  );
}

// Older rooms can contain questions saved before formula validation.
export function hasUsableProblem(item: Concept) {
  return (
    isProblemText(item.question) &&
    (!item.intro || isProblemText(item.intro)) &&
    (item.options ?? []).every(isProblemText)
  );
}
