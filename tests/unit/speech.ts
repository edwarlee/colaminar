import { strict as assert } from "node:assert";
import test from "node:test";
import { speechTiming, textLimits } from "@/lib/config/limits";
import { roomCommand } from "@/lib/room-commands";
import type { SpeakerNote } from "@/lib/contracts";
import {
  languageFor,
  modelUrls,
  speechLanguages,
  speechLanguage,
} from "@/lib/speech";
import {
  combineInsight,
  isCrosstalk,
  similarity,
} from "@/modules/session-engine/discussion";

const at = (ms: number) => new Date(1_800_000_000_000 + ms);
const line = (text: string, start: number, end: number, level = 0.1) => ({
  text,
  level,
  started: at(start),
  ended: at(end),
});

test("the host's browser language picks the model and unknown languages fall back to English", () => {
  assert.equal(languageFor("de-DE"), "de");
  assert.equal(languageFor("de_AT"), "de");
  assert.equal(languageFor("EN-us"), "en");
  assert.equal(languageFor("fr-FR"), "en");
  assert.equal(languageFor(""), "en");
  assert.equal(languageFor(undefined), "en");
  assert.equal(speechLanguages.en.model.id, "medium-streaming-en");
  assert.equal(speechLanguages.de.model.id, "small-streaming-de");
  // The bundled browser runtime only loads a single frontend file.
  for (const { model } of Object.values(speechLanguages))
    assert.equal(
      model.browser,
      (model.files as readonly string[]).includes("frontend.ort"),
    );
});

test("model URLs follow the CDN layout so a mirror can replace the host", () => {
  const model = speechLanguages.de.model;
  const urls = modelUrls(model, "https://models.example.eu/speech/");
  assert.equal(Object.keys(urls).length, model.files.length);
  assert.equal(
    urls["encoder.ort"],
    "https://models.example.eu/speech/model/small-streaming-de/" +
      model.version +
      "/encoder.ort",
  );
});

test("speech commands require consent, bounded lines and a supported language", () => {
  assert.equal(roomCommand.safeParse({ op: "stt" }).success, false);
  const utterance = {
    op: "utterance",
    text: " hello ",
    duration: 900,
    level: 0.2,
  };
  assert.deepEqual(roomCommand.parse(utterance), {
    ...utterance,
    text: "hello",
  });
  for (const change of [
    { text: " " },
    { text: "x".repeat(textLimits.utterance + 1) },
    { duration: speechTiming.maxUtteranceMs + 1 },
    { duration: -1 },
    { level: 1.5 },
  ])
    assert.equal(
      roomCommand.safeParse({ ...utterance, ...change }).success,
      false,
    );
  assert.equal(
    roomCommand.safeParse({ op: "language", language: "de" }).success,
    true,
  );
  assert.equal(
    roomCommand.safeParse({ op: "language", language: "fr" }).success,
    false,
  );
  assert.deepEqual([...speechLanguage.options].sort(), ["de", "en"]);
});

test("simultaneous speakers stay separate and only matching overlapping lines count as crosstalk", () => {
  const near = line("The eigenvector flips its direction", 0, 3000, 0.3);
  // The neighbouring microphone heard the same sentence, partly.
  assert.ok(similarity(near.text, "the eigenvector flips") >= 0.99);
  assert.equal(
    isCrosstalk(near, line("the eigenvector flips", 200, 2900)),
    true,
  );
  // Two people talking at once say different things.
  assert.equal(
    isCrosstalk(near, line("Why does a negative lambda do that?", 500, 2500)),
    false,
  );
  // The same words later are a reply, not an echo.
  assert.equal(
    isCrosstalk(near, line("The eigenvector flips its direction", 9000, 12000)),
    false,
  );
  // A short backchannel overlapping a longer explanation is not crosstalk.
  assert.equal(
    isCrosstalk(
      line(
        "Yes the eigenvector keeps its line and reverses direction when negative",
        0,
        4000,
        0.2,
      ),
      line("Yes", 1000, 1500, 0.5),
    ),
    false,
  );
});

test("insights keep the latest evidence per concept and compute the speaking share", () => {
  const note: SpeakerNote = {
    concept_grasp: "partial",
    task_understood: "yes",
    sticking_points: ["Sign of lambda"],
    explanations: 1,
    questions: 2,
    responses: 0,
  };
  const insight = combineInsight(
    ["Eigenvalues", "Diagonalization"],
    [
      { idx: 0, note },
      {
        idx: 0,
        note: {
          ...note,
          concept_grasp: "solid",
          task_understood: "unclear",
          sticking_points: [],
        },
      },
      { idx: 1, note: { ...note, concept_grasp: "not shown" } },
    ],
    { spokenMs: 30_000, turns: 7 },
    120_000,
  );
  assert.deepEqual(insight.concepts[0], {
    name: "Eigenvalues",
    grasp: "solid",
    task: "yes",
    sticking_points: ["Sign of lambda"],
  });
  assert.equal(insight.concepts[1].grasp, "not shown");
  assert.equal(insight.participation.share, 0.25);
  assert.equal(insight.participation.questions, 6);
  assert.equal(insight.participation.transcribed, true);
  const silent = combineInsight([], [], { spokenMs: 0, turns: 0 }, 0);
  assert.equal(silent.participation.share, null);
  assert.equal(silent.participation.transcribed, false);
});
