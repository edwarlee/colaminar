import { strict as assert } from "node:assert";
import test from "node:test";
import { textLimits } from "@/lib/config/limits";
import { Problem, type Plan } from "@/lib/contracts";
import { roomCommand } from "@/lib/room-commands";
import { nextStep } from "@/modules/session-engine/phases";
import { mastery } from "@/modules/session-engine/facilitator";
import { messages, resolveLocale } from "@/lib/i18n";

const plan: Plan = {
  subject: "Physics",
  subject_tags: [],
  concepts: ["Work", "Energy", "Power"].map((name) => ({
    name,
    difficulty: "introductory",
    intro: name,
    question: "Define " + name,
  })),
};

test("a concept keeps its index through the check, then advances or finishes", () => {
  const steps = [
    "LOBBY",
    "CONCEPT_INTRO",
    "DIAGNOSTIC_SUBMIT",
    "PEER_EXPLAIN",
    "COMPREHENSION_CHECK",
  ] as const;
  for (const [idx, phase] of steps.entries()) {
    assert.deepEqual(
      nextStep({ plan, phase, idx: 0 }),
      idx === steps.length - 1
        ? { phase: "CONCEPT_INTRO", idx: 1 }
        : {
            phase: phase === "DIAGNOSTIC_SUBMIT" ? "REVIEW" : steps[idx + 1],
            idx: 0,
          },
    );
  }
  assert.deepEqual(nextStep({ plan, phase: "COMPREHENSION_CHECK", idx: 2 }), {
    phase: "SYNTHESIZING_MEMORY",
    idx: 2,
  });
});

test("solo mode advances directly to the next diagnostic problem and resolves locales", () => {
  const soloPlan: Plan = { ...plan, solo: true };
  assert.deepEqual(
    nextStep({ plan: soloPlan, phase: "COMPREHENSION_CHECK", idx: 0 }),
    { phase: "DIAGNOSTIC_SUBMIT", idx: 1 },
  );
  assert.deepEqual(
    nextStep({ plan: soloPlan, phase: "COMPREHENSION_CHECK", idx: 2 }),
    { phase: "SYNTHESIZING_MEMORY", idx: 2 },
  );
  assert.equal(resolveLocale("de-DE"), "de");
  assert.equal(resolveLocale("zh-CN"), "zh");
  assert.equal(resolveLocale("zh-Hans"), "zh");
  assert.equal(resolveLocale("en-US"), "en");
  assert.equal(resolveLocale(null), "en");
  assert.deepEqual(Object.keys(messages.en), Object.keys(messages.de));
  assert.deepEqual(Object.keys(messages.en), Object.keys(messages.zh));
});

test("ordinary advancement stops once Memory generation begins", () => {
  for (const phase of ["SYNTHESIZING_MEMORY", "COMPLETED"] as const) {
    assert.throws(
      () => nextStep({ plan, phase, idx: 2 }),
      (error) => error instanceof Problem && error.status === 409,
    );
  }
});

test("mastery counts only students who checked in", () => {
  assert.equal(mastery([]), 0);
  assert.equal(
    mastery([{ check: null }, { check: "Got it" }, { check: "Still fuzzy" }]),
    0.5,
  );
});

test("answer bodies are trimmed, bounded and stripped of unrelated fields", () => {
  const input = { op: "answer", answer: "  one  ", level: 5 };
  assert.deepEqual(
    roomCommand.parse({ ...input, version: 4, check: "Got it" }),
    { op: "answer", answer: "one", level: 5 },
  );
  for (const change of [
    { level: 0 },
    { level: 6 },
    { level: 1.5 },
    { answer: " " },
    { answer: "x".repeat(textLimits.answer + 1) },
  ]) {
    assert.equal(roomCommand.safeParse({ ...input, ...change }).success, false);
  }
});

test("voice and transcription require distinct commands and explicit consent", () => {
  assert.deepEqual(
    roomCommand.parse({ op: "voice", voice: "live", consent: true }),
    { op: "voice", voice: "live" },
  );
  for (const consent of [undefined, false, "true"])
    assert.equal(roomCommand.safeParse({ op: "stt", consent }).success, false);
  assert.equal(
    roomCommand.safeParse({ op: "stt", consent: true }).success,
    true,
  );
});

test("discussion context retrieves limited matching material and past problems only", async () => {
  const { sharedContext } = await import("@/modules/session-engine/context");
  const source =
    "unrelated ".repeat(600) +
    "kinetic energy is conserved in elastic collisions. ".repeat(300);
  const context = sharedContext(
    {
      source,
      title: "Physics",
      phase: "PEER_EXPLAIN",
      idx: 1,
      plan: {
        ...plan,
        concepts: plan.concepts.map((item, i) => ({
          ...item,
          question: "Question " + i,
          recap: "Discussion " + i,
        })),
      },
    },
    "elastic collisions",
  );
  assert.equal(context.previous.length, 1);
  assert.equal(context.previous[0].recap, "Discussion 0");
  assert.doesNotMatch(JSON.stringify(context), /Question 2/);
  assert.ok(context.material.length <= 3);
  assert.match(context.material.join(""), /elastic collisions/);
});

test("agenda edits keep prepared questions only for unchanged concepts", async () => {
  const { editAgenda } = await import("@/modules/session-engine/problems");
  const changed = editAgenda(plan, [
    plan.concepts[1],
    { name: "Work", difficulty: "exam" },
  ]);
  assert.equal(changed.concepts.length, 2);
  assert.equal(changed.concepts[0].question, "Define Energy");
  assert.equal(changed.concepts[1].question, "");
  // Duplicate items in an agenda edit must not clone the same prepared question twice.
  const duplicated = editAgenda(plan, [
    plan.concepts[1],
    { name: "Energy", difficulty: "introductory" },
  ]);
  assert.equal(duplicated.concepts[0].question, "Define Energy");
  assert.equal(duplicated.concepts[1].question, "");
});

test("account scrubbing uses word boundaries and preserves unrelated words", async () => {
  const { scrubText } = await import("@/modules/account");
  assert.equal(
    scrubText("Alex explained a variable to Ava.", "user-1", ["a", "Alex"]),
    "[removed] explained [removed] variable to Ava.",
  );
  assert.equal(
    scrubText("A variable v1 stays intact for c1.", "user-1", ["v", "c", "1"]),
    "A variable v1 stays intact for c1.",
  );
});
