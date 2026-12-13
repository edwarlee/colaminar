import { strict as assert } from "node:assert";
import test from "node:test";
import katex from "katex";
import { isProblemText, splitMath } from "@/lib/math";

test("inline, adjacent and display math preserve the full expression", () => {
  assert.deepEqual(splitMath("Compare $x$ $y$ and $$x+y$$."), [
    "Compare ",
    { tex: "x", display: false },
    " ",
    { tex: "y", display: false },
    " and ",
    { tex: "x+y", display: true },
    ".",
  ]);
  assert.ok(isProblemText("What is $x$ $y$?"));
  assert.ok(isProblemText("An item costs $5."));
  assert.deepEqual(splitMath("\\(x\\)\\[y\\]"), [
    { tex: "x", display: false },
    { tex: "y", display: true },
  ]);
});

test("reject empty math even with visible surrounding text", () => {
  for (const empty of ["$ $", "$$", "$$$$", "$$ \n $$", "\\( \\)", "\\[\\]"]) {
    assert.equal(isProblemText("Evaluate " + empty + "."), false);
  }
});

test("currency amounts and escaped dollar signs are kept as plain text", () => {
  assert.deepEqual(splitMath("The price rose from $10 to $20."), [
    "The price rose from $10 to $20.",
  ]);
  assert.deepEqual(splitMath("Costs \\$10 and \\$20."), [
    "Costs \\$10 and \\$20.",
  ]);
  assert.ok(isProblemText("The price rose from $10 to $20."));
});

test("JSON control escapes render as LaTeX only inside formulas", () => {
  const tex = String.raw`\frac{\beta}{2}\times\theta + \rho + \nabla u`;
  const damaged = JSON.parse(String.raw`"Note:\n$${tex}$"`);
  const parts = splitMath(damaged);
  assert.deepEqual(parts, ["Note:\n", { tex, display: false }]);
  assert.deepEqual(parts, splitMath("Note:\n$" + tex + "$"));
  const formula = parts[1];
  assert.ok(typeof formula !== "string");
  const html = katex.renderToString(formula.tex);
  assert.match(html, /<mfrac>/);
  assert.match(html, /θ/);
});
