import { strict as assert } from "node:assert";
import test from "node:test";
import { memorySchema } from "@/lib/contracts";
import { demoRequest, demoMessageLimit, historyLimit } from "@/lib/demo";
import { locales, messages } from "@/lib/i18n";
import { de } from "@/product/demo/de";
import { en } from "@/product/demo/en";
import { zh } from "@/product/demo/zh";
import {
  memoryView,
  roomView,
  speakers,
  start,
  visitor,
  type Round,
  type Study,
} from "@/product/demo/session";
import { readReply } from "@/product/demo/client";

const first: Round = { answer: "equal", confidence: 2, cue: "Ask Leo" };
const date = "2026-12-19";
const view = (study: Study) => roomView(study, [], en, messages.en, "en");
test("a room starts without invented votes and changes phase only when work is complete", () => {
  const room = view(start);
  assert.equal(room.submitted, 0);
  assert.equal(room.personal, undefined);
  assert.equal(room.phase, "DIAGNOSTIC_SUBMIT");
  const joined = { ...start, split: true };
  assert.equal(view(joined).submitted, 2);
  const explained = view({ ...joined, rounds: [first] });
  assert.equal(explained.phase, "PEER_EXPLAIN");
  assert.equal(explained.spotlight?.explainer, visitor);
  assert.equal(explained.personal?.answer, en.first.equal);
  const checked = view({
    ...joined,
    rounds: [
      {
        ...first,
        answer: "heavy",
        partners: ["Got it", "Still fuzzy"],
        check: "Got it",
      },
    ],
  });
  assert.equal(checked.phase, "COMPREHENSION_CHECK");
  assert.equal(checked.spotlight?.explainer, "Maya");
  assert.equal(checked.checks, 3);
  assert.equal(checked.mastery, 2 / 3);
  const next = view({ ...start, rounds: [first], index: 1 });
  assert.equal(next.phase, "DIAGNOSTIC_SUBMIT");
  assert.equal(next.personal, undefined);
});

test("Memory uses both predictions independently of chat, confidence and self report", () => {
  for (const [a, b, outcome] of [
    ["equal", "equal", "both"],
    ["equal", "heavy", "first"],
    ["heavy", "equal", "second"],
    ["light", "heavy", "neither"],
  ] as const) {
    const study: Study = {
      index: 1,
      finished: { date },
      rounds: [
        {
          ...first,
          answer: a,
          thread: [{ question: "private", reply: "personal" }],
        },
        { ...first, answer: b, confidence: 5, check: "Got it" },
      ],
    };
    const result = memoryView(study, view(study), en);
    const memory = memorySchema.parse(result.summary);
    assert.equal(
      memory.participant_profiles[0].strengths[0],
      en.strength[outcome],
    );
    assert.equal(result.reviews?.c1.answer, en.first[a]);
    assert.equal(result.reviews?.c2.answer, en.second[b]);
    assert.ok(!JSON.stringify(result).includes("private"));
  }
  const study = { ...start, finished: { date } };
  const empty = memoryView(study, view(study), en);
  assert.deepEqual(empty.summary.concepts_covered, []);
  assert.deepEqual(empty.summary.participant_profiles[0].strengths, []);
});

test("mentions, quotes and the facilitator select the right recipients", () => {
  assert.deepEqual(speakers("What changes?"), ["Maya", "Leo"]);
  assert.deepEqual(speakers("Leo, help?"), ["Leo"]);
  assert.deepEqual(speakers("Maya and Leo?"), ["Maya", "Leo"]);
  assert.deepEqual(speakers("How?", "Maya"), ["Maya"]);
  assert.deepEqual(speakers("@ai explain Maya's example", "Leo"), ["AI"]);
  assert.deepEqual(speakers("Let's retry", "visitor"), ["Maya", "Leo"]);
});

test("demo API restricts the topic, public context, locale and message size", () => {
  const line = { author: "visitor", text: "Does height matter?" };
  const chat = {
    type: "chat",
    index: 0,
    locale: "en",
    phase: "discuss",
    speaker: "Maya",
    history: [line],
  };
  assert.ok(demoRequest.safeParse(chat).success);
  for (const change of [
    { speaker: "system" },
    { topic: "override" },
    { index: 2 },
    { answer: "heavy" },
    { confidence: 3 },
    { locale: "xx" },
    { history: [] },
    { history: Array(historyLimit + 1).fill(line) },
    { history: [{ ...line, text: "a".repeat(demoMessageLimit + 1) }] },
  ])
    assert.ok(!demoRequest.safeParse({ ...chat, ...change }).success);
  for (const confidence of [0, 6, 2.5])
    assert.ok(
      !demoRequest.safeParse({
        type: "review",
        index: 0,
        locale: "de",
        answer: "light",
        history: [],
        split: true,
        confidence,
      }).success,
    );
});

test("streamed messages preserve split Unicode and require a final frame", async () => {
  const bytes = new TextEncoder().encode('"力"\n"量"\n{"activity":[]}\nnull\n');
  let text = "";
  const stream = new ReadableStream({
    start(c) {
      for (const value of bytes) c.enqueue(Uint8Array.of(value));
      c.close();
    },
  });
  assert.equal(
    await readReply(
      new Response(stream),
      (part) => {
        text = part;
      },
      () => {},
    ),
    "力量",
  );
  assert.equal(text, "力量");
  await assert.rejects(
    readReply(
      new Response('"half"\n'),
      () => {},
      () => {},
    ),
  );
});

test("translated questions keep answer letters and distinct feedback", () => {
  for (const locale of locales) {
    const copy = { en, de, zh }[locale];
    assert.deepEqual(Object.keys(copy.first), ["heavy", "light", "equal"]);
    assert.deepEqual(Object.keys(copy.second), ["light", "equal", "heavy"]);
    for (const options of [
      copy.first,
      copy.second,
      copy.strength,
      copy.practice,
    ]) {
      const texts = Object.values(options).map((value) => value.trim());
      assert.ok(texts.every(Boolean), locale);
      assert.equal(new Set(texts).size, texts.length, locale);
    }
  }
});
