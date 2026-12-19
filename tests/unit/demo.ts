import { strict as assert } from "node:assert";
import test from "node:test";
import { locales } from "@/lib/i18n";
import { de } from "@/product/demo/de";
import { en } from "@/product/demo/en";
import { zh } from "@/product/demo/zh";
import {
  coaching,
  delay,
  performanceFor,
  start,
  transition,
  type Action,
  type Session,
} from "@/product/demo/session";

function tick(state: Session, expected = state) {
  return transition(state, { type: "tick", expected });
}

test("private answers wait for everyone regardless of who submits first", () => {
  const one = tick(start);
  const both = tick(one);
  assert.deepEqual(one, { phase: "private", peers: 1 });
  assert.deepEqual(both, { phase: "private", peers: 2 });
  assert.ok(delay(start) && delay(one));
  assert.equal(delay(both), undefined);
  assert.equal(tick(both), both);

  const first = { answer: "light", confidence: 2 } as const;
  for (const [count, waiting] of [start, one, both].entries()) {
    let state = transition(waiting, { type: "submit", ...first });
    // A pending timer from before submission or an identical previous run is stale.
    assert.equal(tick(state, waiting), state);
    assert.equal(tick(state, { ...state }), state);
    for (let peers = count; peers <= 2; peers++) {
      assert.deepEqual(state, { phase: "submitted", peers, ...first });
      assert.ok(delay(state));
      state = tick(state);
    }
    assert.deepEqual(state, { phase: "opening", ...first });
  }
});

test("only the intended action advances each step and Memory retains both reply paths", () => {
  for (const reply of ["force", "bundle"] as const) {
    const first = { answer: "equal", confidence: 5 } as const;
    const steps: [Session["phase"], Action?][] = [
      ["private", { type: "submit", ...first }],
      ["submitted"],
      ["opening"],
      ["reply", { type: "reply", reply }],
      ["exchange"],
      ["exchange"],
      ["exchange"],
      ["ready", { type: "drop" }],
      ["falling"],
      ["drop", { type: "check" }],
      ["check", { type: "verify", transfer: "heavy" }],
      ["rising"],
      ["result", { type: "memory" }],
    ];
    let state = tick(tick(start));
    let elapsed = 0;
    for (const [phase, action] of steps) {
      assert.equal(state.phase, phase);
      for (const [, other] of steps) {
        if (other && other !== action)
          assert.equal(
            transition(state, other),
            state,
            `${other.type} during ${phase}`,
          );
      }
      const ms = delay(state);
      if (action) {
        assert.equal(ms, undefined);
        assert.equal(tick(state), state);
      } else {
        assert.ok(ms && ms > 0);
        elapsed += ms;
      }
      const event = action ?? { type: "tick", expected: state };
      state = transition(state, event);
      assert.equal(transition(state, event), state);
    }
    // Leave most of the minute for reading, decisions and the experiment.
    assert.ok(elapsed >= 8_000 && elapsed <= 20_000);
    assert.deepEqual(state, {
      phase: "memory",
      ...first,
      reply,
      transfer: "heavy",
    });
    assert.equal(delay(state), undefined);
    assert.equal(tick(state), state);
  }
});

test("coaching uses the prediction for the role and confidence for the prompt", () => {
  for (const answer of ["equal", "heavy", "light"] as const) {
    const role = answer === "equal" ? "teach" : "ask";
    const levels = ["low", "low", "mid", "high", "high"];
    for (const [i, certainty] of levels.entries()) {
      assert.deepEqual(coaching({ answer, confidence: i + 1 }), {
        role,
        certainty,
      });
    }
  }
});

test("Memory credits only correct predictions, independently of confidence and reply", () => {
  for (const [answer, transfer, outcome] of [
    ["equal", "equal", "both"],
    ["equal", "heavy", "first"],
    ["light", "equal", "second"],
    ["heavy", "light", "neither"],
  ] as const) {
    for (const reply of ["force", "bundle"] as const) {
      for (const confidence of [1, 5])
        assert.equal(
          performanceFor({ answer, transfer, reply, confidence }),
          outcome,
        );
    }
  }
});

test("changing language keeps answer letters stable and every branch distinct", () => {
  for (const locale of locales) {
    const copy = { en, de, zh }[locale];
    assert.deepEqual(Object.keys(copy.first), ["heavy", "light", "equal"]);
    assert.deepEqual(Object.keys(copy.second), ["light", "equal", "heavy"]);
    for (const options of [
      copy.first,
      copy.second,
      copy.diagnosis,
      copy.review,
      copy.coach.teach,
      copy.coach.ask,
      copy.replies.teach,
      copy.replies.ask,
      copy.answer,
      copy.strength,
      copy.practice,
      copy.next,
    ]) {
      const texts = Object.values(options).map((value) => value.trim());
      assert.ok(texts.every(Boolean), locale);
      assert.equal(new Set(texts).size, texts.length, locale);
    }
  }
});
