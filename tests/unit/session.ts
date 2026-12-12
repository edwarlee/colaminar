import { strict as assert } from "node:assert";
import test from "node:test";
import { textLimits } from "@/lib/config/limits";
import { Problem, type Plan } from "@/lib/contracts";
import { roomCommand } from "@/lib/room-commands";
import { nextStep } from "@/modules/session-engine/phases";
import { mastery } from "@/modules/session-engine/facilitator";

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
        : { phase: steps[idx + 1], idx: 0 },
    );
  }
  assert.deepEqual(nextStep({ plan, phase: "COMPREHENSION_CHECK", idx: 2 }), {
    phase: "SYNTHESIZING_MEMORY",
    idx: 2,
  });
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
    assert.equal(
      roomCommand.safeParse({ op: "stt-token", consent }).success,
      false,
    );
  assert.equal(
    roomCommand.safeParse({ op: "stt-token", consent: true }).success,
    true,
  );
});
