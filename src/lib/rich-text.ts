import MarkdownIt from "markdown-it";
import katex from "katex";
import { formula, mathEnvironments, splitMath } from "./math";

// Markdown never accepts HTML or remote images from a conversation. Only the
// renderer and untrusted-mode KaTeX produce markup.
const md = new MarkdownIt({ html: false, breaks: true, linkify: false });
md.disable("image");
// Choice labels and quoted excerpts can already be inside a button.
for (const name of ["link_open", "link_close"] as const) {
  md.renderer.rules[name] = (tokens, i, options, env, self) =>
    env.inline ? "" : self.renderToken(tokens, i, options);
}
md.validateLink = (url) => /^https?:\/\//i.test(url);
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>';
md.renderer.rules.table_close = () => "</table></div>";

const atFormula = new RegExp(formula.source, "y");
const envOpen = new RegExp(`^\\\\begin\\{(${mathEnvironments})\\}`);

// Parse multi-line display equations ($$...$$, \[...\], \begin{pmatrix}...\end{pmatrix})
// at the block level so blank lines, negative entries (-1), pipes (|), or \\ never
// get split into separate paragraphs, lists, or tables.
md.block.ruler.before(
  "fence",
  "formula_block",
  (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine];
    const lineEnd = state.eMarks[startLine];
    const firstLine = state.src.slice(startPos, lineEnd);
    const trimmed = firstLine.trim();

    let closeDelim: string | null = null;
    if (trimmed.startsWith("$$")) closeDelim = "$$";
    else if (trimmed.startsWith("\\[")) closeDelim = "\\]";
    else {
      const m = envOpen.exec(trimmed);
      if (m) closeDelim = `\\end{${m[1]}}`;
    }
    if (!closeDelim) return false;

    const openLen =
      closeDelim === "$$" || closeDelim === "\\]"
        ? 2
        : trimmed.indexOf("}") + 1;

    // Single-line display formula: e.g. $$\begin{pmatrix}1 & 2 \\ 3 & 4\end{pmatrix}$$
    const afterOpen = trimmed.slice(openLen);
    if (afterOpen.endsWith(closeDelim) && afterOpen.length > closeDelim.length) {
      if (silent) return true;
      state.line = startLine + 1;
      const token = state.push("formula_block", "", 0);
      token.block = true;
      token.content = trimmed;
      token.map = [startLine, state.line];
      return true;
    }
    // Single-line empty $$ or \[\] — let inline rule / validator handle it.
    if (
      (closeDelim === "$$" || closeDelim === "\\]") &&
      afterOpen.endsWith(closeDelim)
    ) {
      return false;
    }

    // Multi-line block: scan forward for the closing delimiter.
    let nextLine = startLine + 1;
    let found = false;
    while (nextLine < endLine) {
      const pos = state.bMarks[nextLine] + state.tShift[nextLine];
      const max = state.eMarks[nextLine];
      const line = state.src.slice(pos, max).trim();
      if (line.endsWith(closeDelim)) {
        found = true;
        break;
      }
      nextLine++;
    }

    if (!found) {
      if (state.env.streaming) {
        if (silent) return true;
        state.line = endLine;
        const token = state.push("formula_streaming", "", 0);
        token.block = true;
        return true;
      }
      return false;
    }

    if (silent) return true;
    const raw = state.getLines(startLine, nextLine + 1, 0, false).trim();
    state.line = nextLine + 1;
    const token = state.push("formula_block", "", 0);
    token.block = true;
    token.content = raw;
    token.map = [startLine, state.line];
    return true;
  },
  { alt: ["paragraph", "reference", "blockquote", "list"] },
);

md.inline.ruler.before("escape", "formula", (state, silent) => {
  const start = state.pos;
  if (state.src[start] !== "$" && state.src[start] !== "\\") return false;
  atFormula.lastIndex = start;
  const match = atFormula.exec(state.src);
  if (
    state.env.streaming &&
    (!match || match[0] === "$$") &&
    /^(?:\$|\\[[(]|\\begin\{)/.test(state.src.slice(start))
  ) {
    if (!silent) state.pending += "…";
    state.pos = state.posMax;
    return true;
  }
  if (!match || atFormula.lastIndex > state.posMax) return false;
  state.pos = atFormula.lastIndex;
  if (!silent) state.push("formula", "", 0).content = match[0];
  return true;
});

function renderFormulaHtml(
  raw: string,
  env: { copy?: boolean },
  inLink: boolean,
  forceDisplay = false,
) {
  const part = splitMath(raw)[0];
  if (!part || typeof part === "string" || !part.tex.trim())
    return md.utils.escapeHtml(raw);
  const tex = part.tex;
  let display = forceDisplay || part.display;
  let markup: string;
  try {
    markup = katex.renderToString(tex, {
      displayMode: display,
      trust: false,
      maxExpand: 1000,
      maxSize: 12,
      strict: "ignore",
    });
  } catch {
    if (!display) {
      try {
        display = true;
        markup = katex.renderToString(tex, {
          displayMode: true,
          trust: false,
          maxExpand: 1000,
          maxSize: 12,
          strict: "ignore",
        });
      } catch {
        return (
          '<code class="math-fallback">' + md.utils.escapeHtml(raw) + "</code>"
        );
      }
    } else {
      return (
        '<code class="math-fallback">' + md.utils.escapeHtml(raw) + "</code>"
      );
    }
  }
  const eq = '<span class="math-scroll">' + markup + "</span>";
  if (!env.copy || inLink) return eq;
  const copy =
    '<button type="button" class="tex-copy" aria-label="Copy LaTeX" title="Copy LaTeX" data-tex="' +
    md.utils.escapeHtml(tex.trim()) +
    '"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M4 13H3V3h10v1"/></svg></button>';
  return (
    '<span class="formula-wrap' +
    (display ? " block-math" : "") +
    '">' +
    eq +
    copy +
    "</span>"
  );
}

md.renderer.rules.formula = (tokens, i, _options, env) => {
  const inLink =
    tokens[i].level > 0 &&
    tokens
      .slice(0, i)
      .findLast((t) => t.type === "link_open" || t.type === "link_close")
      ?.type === "link_open";
  return renderFormulaHtml(tokens[i].content, env, inLink, false);
};

md.renderer.rules.formula_block = (tokens, i, _options, env) =>
  '<div class="formula-block">' +
  renderFormulaHtml(tokens[i].content, env, false, true) +
  "</div>\n";

md.renderer.rules.formula_streaming = () => "<p>…</p>\n";

// Leave incomplete expressions in the stream unparsed until the next chunk.
export function renderRichText(
  text: string,
  inline = false,
  streaming = false,
) {
  return inline
    ? md.renderInline(text, { copy: false, inline: true })
    : md.render(text, { copy: true, streaming });
}
