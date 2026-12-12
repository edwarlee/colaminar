import { strict as assert } from "node:assert";
import test, { type TestContext } from "node:test";
import { z } from "zod";

// Configure only this test process, before importing the provider's feature flags.
process.env.COLAMINAR_MODE = "auto";
process.env.NEBIUS_API_KEY = "test";
process.env.NEBIUS_REASONING_MODEL = "reasoning";

function mockProvider(t: TestContext, responses: (number | string)[]) {
  const calls: {
    response_format?: {
      type: string;
      json_schema?: { strict: boolean; schema: z.core.JSONSchema.JSONSchema };
    };
    messages: { content: string }[];
  }[] = [];
  t.mock.method(console, "warn", () => {});
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      const value = responses.shift();
      assert.notEqual(value, undefined);
      if (typeof value === "number") {
        return Response.json(
          { error: { message: "private provider details" } },
          { status: value },
        );
      }
      return Response.json({
        id: "test",
        created: 1,
        model: "reasoning",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: { role: "assistant", content: value },
          },
        ],
      });
    },
  );
  return calls;
}

async function generate() {
  const { structured } = await import("@/lib/ai/models");
  return structured(z.object({ math: z.string() }), "test", {}, () => ({
    math: "offline",
  }));
}

test("retry malformed math JSON once and preserve LaTeX escapes", async (t) => {
  const math = String.raw`$\int x^2 dx$`;
  const calls = mockProvider(t, [
    String.raw`{"math":"$\int x^2 dx$"}`,
    JSON.stringify({ math }),
  ]);
  assert.deepEqual(await generate(), { math });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].response_format?.type, "json_schema");
  assert.match(calls[1].messages.at(-1)!.content, /plain text for math/);
});

test("models rejecting JSON mode can return validated text", async (t) => {
  const calls = mockProvider(t, [400, '{"math":"ok"}']);
  assert.deepEqual(await generate(), { math: "ok" });
  assert.equal(calls[1].response_format, undefined);
  assert.match(calls[1].messages.at(-1)!.content, /math: string/);
});

test("do not retry rejected keys or expose upstream response bodies", async (t) => {
  const calls = mockProvider(t, [401]);
  await assert.rejects(generate(), (error: Error) => {
    assert.match(error.message, /API key/);
    assert.doesNotMatch(error.message, /private provider details/);
    return true;
  });
  assert.equal(calls.length, 1);
});

test("Memory repairs a missing student and maps profiles by label even when reordered", async (t) => {
  const { synthesizeMemory } = await import("@/modules/memory/synthesize");
  const concept = {
    name: "Motion",
    intro: "Observe motion",
    difficulty: "easy",
    question: "What is velocity?",
  };
  const room = {
    title: "Kinematics",
    idx: 0,
    plan: { subject: "Physics", subject_tags: [], concepts: [concept] },
  };
  const members = [
    { user: crypto.randomUUID() },
    { user: crypto.randomUUID() },
  ];
  const concepts = {
    c1: {
      key_takeaway: "Velocity has direction",
      ideal_answer: "Rate of change of position",
      misconceptions_resolved: [],
    },
  };
  const s1 = {
    strengths: ["Motion"],
    weaknesses: [],
    recommended_next_topics: [],
  };
  const s2 = { ...s1, strengths: [] };
  const calls = mockProvider(t, [
    JSON.stringify({ concepts, students: { s1 } }),
    JSON.stringify({ concepts, students: { s2, s1 } }),
  ]);
  const result = await synthesizeMemory(room, members, [], [], []);
  assert.equal(calls.length, 2);
  assert.match(calls[1].messages.at(-1)!.content, /"path":\["students","s2"\]/);
  for (const member of members)
    assert.ok(!JSON.stringify(calls).includes(member.user));
  assert.deepEqual(result.participant_profiles, [
    { user_id: members[0].user, ...s1 },
    { user_id: members[1].user, ...s2 },
  ]);
  const properties = calls[0].response_format?.json_schema?.schema.properties;
  const students = properties?.students;
  assert.ok(students && typeof students === "object");
  assert.deepEqual(Object.keys(students.properties ?? {}), ["s1", "s2"]);
  assert.equal(students.additionalProperties, false);
  assert.equal(result.qa_pairs[0].question, concept.question);
  assert.equal(result.concepts_covered[0].group_mastery_score, 0);
});

test("Exam generation defers problems, enforces format and requests strict feedback", async (t) => {
  const { buildPlan, chooseExplainer } =
    await import("@/modules/session-engine/facilitator");
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const outline = {
    subject: "Mechanics",
    subject_tags: ["Energy"],
    concepts: ["Work", "Power", "Energy"].map((name) => ({
      name,
      difficulty: "introductory",
    })),
  };
  const item = {
    question: "Which unit measures energy?",
    intro: "Select one.",
    options: ["J", "N", "m", "s"],
  };
  const assessment = {
    explainer: "a",
    partners: ["b"],
    cue: "Compare dimensions.",
    misconceptions: [],
    evaluations: ["a", "b"].map((user_id, i) => ({
      user_id,
      understood_points: [],
      misconceptions: [],
      mastery_estimate: 1 - i,
      feedback: {
        verdict: i ? "Incorrect" : "Correct",
        reason: "Check the units.",
        hint: "Consider force times distance.",
      },
    })),
  };
  const calls = mockProvider(
    t,
    [outline, { ...item, options: [] }, item, assessment].map((value) =>
      JSON.stringify(value),
    ),
  );
  const plan = await buildPlan("Energy", "", [], "Exam", 25);
  assert.ok(plan.concepts.every((c) => !c.question));
  assert.equal(calls.length, 1);
  const room = { idx: 0, plan, source: "", title: "Energy", spotlight: null };
  const generated = await makeProblem(room, 0, "Multiple choice");
  assert.deepEqual(generated.options, item.options);
  const result = await chooseExplainer(
    { ...room, plan: { ...plan, concepts: [generated] } },
    [
      { user: "a", answer: "J", level: 5 },
      { user: "b", answer: "m", level: 2 },
    ],
  );
  assert.equal(result.evaluations[1].feedback.verdict, "Incorrect");
  assert.match(calls[3].messages.at(-1)!.content, /"mode":"Exam"/);
});

test("Qwen schema echo during room creation retries with field guidance and no literal schema", async (t) => {
  const { buildPlan } = await import("@/modules/session-engine/facilitator");
  const { planSchema } = await import("@/lib/contracts");
  const topic = "L'Hopital's Rule";
  const agenda = {
    subject: topic,
    subject_tags: ["Calculus"],
    concepts: ["Indeterminate forms", "Conditions", "Repeated application"].map(
      (name) => ({ name, difficulty: "introductory" }),
    ),
  };
  const echo = z.toJSONSchema(planSchema);
  const calls = mockProvider(t, [JSON.stringify(echo), JSON.stringify(agenda)]);
  const plan = await buildPlan(topic, "", [], "Learn", 20);
  assert.equal(plan.concepts.length, 3);
  assert.equal(plan.concepts[0].name, "Indeterminate forms");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].response_format?.type, "json_schema");
  assert.equal(calls[0].response_format.json_schema?.strict, true);
  assert.deepEqual(
    calls[0].response_format.json_schema?.schema.properties,
    echo.properties,
  );
  for (const call of calls) {
    const prompt = call.messages.at(-1)!.content;
    assert.ok(prompt.includes(topic));
    assert.doesNotMatch(prompt, /\$schema|additionalProperties|"properties"/);
  }
  assert.equal(calls[1].response_format, undefined);
  assert.match(
    calls[1].messages.at(-1)!.content,
    /concepts: array of .*name: string, difficulty: string/,
  );
});

const brokenQuestion = "What is the value of" + " $".repeat(1190);
const calculus = {
  title: "L'Hopital's Rule",
  source: "",
  spotlight: null,
  plan: {
    subject: "Calculus",
    subject_tags: [],
    mode: "Learn" as const,
    minutes: 20,
    concepts: [
      {
        name: "Indeterminate Forms",
        difficulty: "introductory",
        intro: "Consider $0/0$ or $\\infty/\\infty$.",
        question: brokenQuestion,
        options: ["$0$", "$1$", "$e$", "$2$"],
      },
    ],
  },
};

test("a question filled with empty formulas is retried and excluded from history", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const { intro, question, options } = calculus.plan.concepts[0];
  const complete = "What is the value of lim(x → 0) sin(x)/x?";
  const calls = mockProvider(t, [
    JSON.stringify({ intro, question, options }),
    JSON.stringify({ intro, question: complete, options }),
  ]);
  const result = await makeProblem(calculus, 0, "Multiple choice");
  assert.equal(result.question, complete);
  assert.equal(calls.length, 2);
  assert.doesNotMatch(
    calls[0].messages.at(-1)!.content,
    /What is the value of/,
  );
  assert.match(calls[1].messages.at(-1)!.content, /without dollar signs/);
  assert.match(calls[1].messages.at(-1)!.content, /"path":\["question"\]/);
});

test("reject a second incomplete response instead of publishing empty choices", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const question = "Evaluate $\\lim_{x \\to 0} \\frac{\\sin x}{x}$.";
  const { intro, options } = calculus.plan.concepts[0];
  const calls = mockProvider(t, [
    JSON.stringify({ intro: "Consider $$  $$.", question, options }),
    JSON.stringify({ intro, question, options: ["0", "1", "2", "$ $"] }),
  ]);
  await assert.rejects(
    makeProblem(calculus, 0, "Multiple choice"),
    /invalid response/,
  );
  assert.equal(calls.length, 2);
});
