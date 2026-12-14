import MarkdownIt from "markdown-it";
import katex from "katex";
import { formula, splitMath } from "./math";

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
md.inline.ruler.before("escape", "formula", (state, silent) => {
  const start = state.pos;
  if (state.src[start] !== "$" && state.src[start] !== "\\") return false;
  atFormula.lastIndex = start;
  const match = atFormula.exec(state.src);
  if (
    state.env.streaming &&
    (!match || match[0] === "$$") &&
    /^(?:\$|\\[[(])/.test(state.src.slice(start))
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

md.renderer.rules.formula = (tokens, i, _options, env) => {
  const raw = tokens[i].content;
  const part = splitMath(raw)[0];
  if (!part || typeof part === "string" || !part.tex.trim())
    return md.utils.escapeHtml(raw);
  const { tex, display } = part;
  let markup;
  try {
    markup = katex.renderToString(tex, {
      displayMode: display,
      trust: false,
      maxExpand: 500,
      maxSize: 12,
      strict: "ignore",
    });
  } catch {
    return (
      '<code class="math-fallback">' + md.utils.escapeHtml(raw) + "</code>"
    );
  }
  const eq = '<span class="math-scroll">' + markup + "</span>";
  if (
    !env.copy ||
    (tokens[i].level > 0 &&
      tokens
        .slice(0, i)
        .findLast((t) => t.type === "link_open" || t.type === "link_close")
        ?.type === "link_open")
  )
    return eq;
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
};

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
