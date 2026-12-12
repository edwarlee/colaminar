import { strict as assert } from "node:assert";
import test from "node:test";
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
