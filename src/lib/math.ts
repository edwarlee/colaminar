import type { Concept } from "./contracts";

export const mathEnvironments =
  "pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|matrix|smallmatrix|array|cases|dcases|rcases|aligned|align\\*?|equation\\*?|gather\\*?|split|CD";

const displayOnlyEnv = /\\begin\{(?:align\*?|equation\*?|gather\*?)\}/;

// Validation and rendering must agree about where a formula starts and ends.
// Match whole formulas so the space between "$x$ $y$" isn't an empty one.
// Use an odd-backslash lookbehind so LaTeX line breaks (\\) before closing delimiters still close.
export const formula = new RegExp(
  String.raw`(?<!(?<!\\)(?:\\\\)*\\)\$\$([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\$\$` +
    "|" +
    String.raw`(?<!(?<!\\)(?:\\\\)*\\)\$((?:\\begin\{[a-zA-Z*]+\}[\s\S]*?\\end\{[a-zA-Z*]+\}|[^$\n]|\n(?=(?:abla|eq|u|ot(?:in)?|eg)\b))*?)(?<!(?<!\\)(?:\\\\)*\\)\$(?![0-9])` +
    "|" +
    String.raw`(?<!(?<!\\)(?:\\\\)*\\)\\\[([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\\\]` +
    "|" +
    String.raw`(?<!(?<!\\)(?:\\\\)*\\)\\\(([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\\\)` +
    "|" +
    String.raw`(?<!(?<!\\)(?:\\\\)*\\)(\\begin\{(${mathEnvironments})\}[\s\S]*?\\end\{\6\})`,
  "g",
);

export function splitMath(text: string) {
  const parts: (string | { tex: string; display: boolean })[] = [];
  let start = 0;
  for (const match of text.matchAll(formula)) {
    if (match.index > start) parts.push(text.slice(start, match.index));
    const [, block, inline, brackets, parentheses, env] = match;
    // A single backslash in model JSON turns \frac into a form feed + "rac",
    // \theta into a tab + "heta", etc. Repair only recognized math commands.
    let tex = (block ?? inline ?? brackets ?? parentheses ?? env).replace(
      /\f(?=rac\b|orall\b|lat\b)|\t(?=heta\b|imes\b|ext(?:bf|rm|it|sf|tt)?\b|frac\b|an\b|au\b|ilde\b|riangle\b|op\b|o\b)|[\b](?=eta\b|egin\b|ar\b|inom\b|oldsymbol\b|f\b|b\b|ig[glmr]?\b)|\r(?=ight(?:arrow)?\b|ho\b|angle\b|ceil\b|floor\b)|\n(?=abla\b|eq\b|u\b|ot(?:in)?\b|eg\b)/g,
      (control) => JSON.stringify(control).slice(1, -1),
    );
    // Some saved AI summaries use word placeholders inside a single formula.
    // Require the integral marker to avoid rewriting ordinary bracket notation.
    if (tex.includes("[integral]")) {
      tex = tex
        .replaceAll("[integral]", "\\int ")
        .replaceAll("[dot]", "\\cdot ")
        .replaceAll("[dt]", "\\,dt");
    }
    parts.push({
      tex,
      display:
        block !== undefined ||
        brackets !== undefined ||
        env !== undefined ||
        displayOnlyEnv.test(tex),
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
