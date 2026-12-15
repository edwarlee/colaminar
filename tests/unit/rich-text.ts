import test from "node:test";
import assert from "node:assert/strict";
import { renderRichText } from "../../src/lib/rich-text";

test("Markdown preserves math inside emphasis, blocks and inline code", () => {
  const html = renderRichText(
    "**Energy** $E_k$ and \\(a_1 + a_2\\)\n\n$$\\frac{1}{2} mv^2$$\n\n\\[x^2\\]\n\n- *Momentum*\n- `$literal$`",
  );
  assert.match(html, /<strong>Energy<\/strong>/);
  assert.match(html, /<em>Momentum<\/em>/);
  assert.equal(html.match(/class="katex"/g)?.length, 4);
  assert.equal(html.match(/class="katex-display"/g)?.length, 2);
  assert.match(html, /<code>\$literal\$<\/code>/);
  assert.match(html, /data-tex="\\frac\{1\}\{2\} mv\^2"/);
});

test("incomplete and invalid equations don't interrupt surrounding content", () => {
  assert.equal(
    renderRichText("Here $$\\frac{2}", false, true).trim(),
    "<p>Here …</p>",
  );
  assert.match(
    renderRichText("Here $\\unknown{n}$ **after**"),
    /math-fallback.*<strong>after/,
  );
  assert.doesNotMatch(renderRichText("$x$", true), /<button/);
});

test("render structured notes without interpreting embedded HTML or loading images", () => {
  const html = renderRichText(
    "> **Note**\n\n| x | y |\n|---|---|\n| 2 | 4 |\n\n1. Test\n2. Next\n\n~~~py\nx = '$z$'\n~~~\n\n<img src=x> ![pic](https://example.com/image) [Read](https://example.com)",
  );
  assert.match(html, /<blockquote>/);
  assert.match(html, /<table>/);
  assert.match(html, /<ol>/);
  assert.match(html, /language-py/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.doesNotMatch(html, /<img|class="katex"/);
});

test("repair archived integral placeholders in rendered and copied math only", () => {
  const html = renderRichText(
    "$[integral]_C F[dot]dr = [integral]_a^b F(r(t))[dot]r'(t)[dt]$",
  );
  assert.doesNotMatch(html, /\[(integral|dot|dt)\]|math-fallback/);
  assert.ok(
    html.includes(
      'data-tex="\\int _C F\\cdot dr = \\int _a^b F(r(t))\\cdot r\'(t)\\,dt"',
    ),
  );
  assert.match(
    renderRichText("ordinary [integral] and $[dt]$"),
    /ordinary \[integral\]/,
  );
  assert.match(renderRichText("$[dt]$"), /data-tex="\[dt\]"/);
});

test("multi-line matrices, bare environments, and trailing line breaks render cleanly", () => {
  const multilineMatrix = [
    "Consider:",
    "",
    "$$",
    "A = \\begin{pmatrix}",
    "1 & -2 \\\\",
    "-3 & 4 \\\\",
    "\\end{pmatrix}",
    "$$",
    "",
    "\\[",
    "\\begin{bmatrix}",
    "a & b \\\\",
    "",
    "c & d",
    "\\end{bmatrix}",
    "\\]",
    "",
    "\\begin{vmatrix}",
    "1 & 0 \\\\",
    "0 & 1",
    "\\end{vmatrix}",
  ].join("\n");
  const html = renderRichText(multilineMatrix);
  assert.equal(html.match(/class="katex-display"/g)?.length, 3);
  assert.equal(html.match(/class="mtable"/g)?.length, 3);
  assert.doesNotMatch(html, /math-fallback/);
  assert.doesNotMatch(html, /<ul>/);

  // Inline multi-line matrix and trailing \\ before $$
  const inlineMatrix = renderRichText(
    "Matrix $\\begin{pmatrix}\n1 & 2 \\\\\n3 & 4\n\\end{pmatrix}$ and $$a \\\\ b \\\\$$",
  );
  assert.equal(inlineMatrix.match(/class="katex"/g)?.length, 2);
  assert.doesNotMatch(inlineMatrix, /math-fallback/);

  // Display-only align environment inside inline delimiters still renders
  const aligned = renderRichText(
    "$\\begin{align*} x &= 1 \\\\ y &= 2 \\end{align*}$",
  );
  assert.match(aligned, /class="katex-display"/);
  assert.doesNotMatch(aligned, /math-fallback/);

  // Streaming unclosed multi-line matrix block doesn't leak raw LaTeX
  const streaming = renderRichText(
    "$$\n\\begin{pmatrix}\n1 & 2 \\\\",
    false,
    true,
  );
  assert.equal(streaming.trim(), "<p>…</p>");
});
