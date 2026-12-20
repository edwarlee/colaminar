import { strict as assert } from "node:assert";
import test, { type TestContext } from "node:test";
import { z } from "zod";

// Configure only this test process, before importing the provider's feature flags.
process.env.COLAMINAR_MODE = "auto";
process.env.NEBIUS_API_KEY = "test";
process.env.NEBIUS_REASONING_MODEL = "reasoning";
process.env.NEBIUS_FAST_MODEL = "fast";

function mockProvider(
  t: TestContext,
  responses: (number | string)[],
  firstTruncated = false,
) {
  const calls: {
    model: string;
    max_tokens?: number;
    temperature?: number;
    chat_template_kwargs?: { thinking: boolean; enable_thinking: boolean };
    reasoning_effort?: string;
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
            finish_reason:
              firstTruncated && calls.length === 1 ? "length" : "stop",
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
  assert.match(
    calls[1].messages.at(-1)!.content,
    /Keep math inside \$\.\.\.\$/,
  );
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
    answerKeys: {},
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

test("fast planning defers problems, then a blind solve checks the private key", async (t) => {
  const { buildPlan } = await import("@/modules/session-engine/facilitator");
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
  const key = {
    correct: "A",
    explanation: "Energy is measured in joules.",
    hint: "Think about work.",
  };
  const calls = mockProvider(
    t,
    [
      outline,
      { ...item, key: null },
      { ...item, key },
      { solution: "Joule", verdict: "A" },
    ].map((value) => JSON.stringify(value)),
  );
  const plan = await buildPlan("Energy", "", [], "Exam", 3);
  assert.ok(plan.concepts.every((c) => !c.question));
  assert.deepEqual(
    calls.map((c) => c.model),
    ["fast"],
  );
  const room = { idx: 0, plan, source: "", title: "Energy", spotlight: null };
  const generated = await makeProblem(room, 0, "Multiple choice");
  assert.deepEqual(generated.concept.options, item.options);
  assert.ok(generated.key);
  assert.equal(generated.key.answer, "J");
  assert.doesNotMatch(
    JSON.stringify(generated.concept),
    /joules|correct|hint|explanation|key/,
  );
  const { gradeChoice, selectSpotlight } =
    await import("@/modules/session-engine/grading");
  const entries = [
    { user: "a", answer: "J", level: 2 },
    { user: "b", answer: "m", level: 5 },
  ];
  const grades = entries.map((e) => gradeChoice(e, generated.key!));
  assert.equal(grades[0].feedback.verdict, "Correct");
  assert.equal(grades[1].feedback.verdict, "Incorrect");
  assert.equal(selectSpotlight(entries, grades)?.explainer, "a");
  assert.equal(selectSpotlight([entries[0]], [grades[0]]), null);
  assert.deepEqual(
    calls.map((c) => c.model),
    ["fast", "reasoning", "reasoning", "reasoning"],
  );
  assert.deepEqual(
    JSON.parse(calls[3].messages.at(-1)!.content.split("\nInput: ")[1]),
    item,
  );
  assert.equal(calls[3].temperature, 0.2);
  assert.equal(calls[2].chat_template_kwargs, undefined);
  assert.equal(calls[3].reasoning_effort, undefined);
  assert.match(calls[2].messages.at(-1)!.content, /"mode":"Exam"/);
});

test("short answers use compact private grades by alias, never IDs or model-assigned speakers", async (t) => {
  const { reviewUnkeyed, selectSpotlight } =
    await import("@/modules/session-engine/grading");
  const concept = {
    ...calculus.plan.concepts[0],
    options: [],
    question: "What is a limit?",
  };
  const entries = [
    { user: crypto.randomUUID(), answer: "no idea", level: 5 },
    { user: crypto.randomUUID(), answer: "a value approached", level: 2 },
  ];
  const feedback = { reason: "Private reason", hint: "Private hint" };
  const calls = mockProvider(t, [
    JSON.stringify({
      grades: {
        s2: { ...feedback, verdict: "Correct" },
        s1: { ...feedback, verdict: "Incorrect" },
      },
    }),
  ]);
  const { evaluations } = await reviewUnkeyed(
    { idx: 0, plan: { ...calculus.plan, mode: "Exam", concepts: [concept] } },
    entries,
  );
  assert.equal(calls[0].model, "reasoning");
  assert.match(calls[0].messages.at(-1)!.content, /"mode":"Exam"/);
  for (const entry of entries)
    assert.ok(!JSON.stringify(calls).includes(entry.user));
  assert.equal(evaluations[0].feedback.verdict, "Incorrect");
  const spotlight = selectSpotlight(entries, evaluations);
  assert.equal(spotlight?.explainer, entries[1].user);
  assert.doesNotMatch(JSON.stringify(spotlight), /Private/);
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
  const echo = z.toJSONSchema(planSchema(3));
  const calls = mockProvider(t, [JSON.stringify(echo), JSON.stringify(agenda)]);
  const plan = await buildPlan(topic, "", [], "Learn", 3);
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

const limitKey = {
  correct: "B",
  explanation: "The limit is one.",
  hint: "Use the derivative of sine.",
};
const brokenQuestion = "What is the value of" + " $".repeat(1190);
const calculus = {
  title: "L'Hopital's Rule",
  source: "",
  spotlight: null,
  plan: {
    subject: "Calculus",
    subject_tags: [],
    mode: "Learn" as const,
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
    JSON.stringify({ intro, question, options, key: limitKey }),
    JSON.stringify({ intro, question: complete, options, key: limitKey }),
    JSON.stringify({ solution: "One", verdict: "B" }),
  ]);
  const result = await makeProblem(calculus, 0, "Multiple choice");
  assert.equal(result.concept.question, complete);
  assert.equal(calls.length, 3);
  assert.doesNotMatch(
    calls[0].messages.at(-1)!.content,
    /What is the value of/,
  );
  assert.match(
    calls[1].messages.at(-1)!.content,
    /double every LaTeX backslash/,
  );
  assert.match(calls[1].messages.at(-1)!.content, /"path":\["question"\]/);
});

test("reject a second incomplete response instead of publishing empty choices", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const question = "Evaluate $\\lim_{x \\to 0} \\frac{\\sin x}{x}$.";
  const { intro, options } = calculus.plan.concepts[0];
  const calls = mockProvider(t, [
    JSON.stringify({
      intro: "Consider $$  $$.",
      key: limitKey,
      question,
      options,
    }),
    JSON.stringify({
      intro,
      question,
      key: limitKey,
      options: ["0", "1", "2", "$ $"],
    }),
  ]);
  await assert.rejects(
    makeProblem(calculus, 0, "Multiple choice"),
    /invalid response/,
  );
  assert.equal(calls.length, 2);
});

test("legacy choice review recovers only the key and keeps it aligned after reordering", async (t) => {
  const { reviewUnkeyed } = await import("@/modules/session-engine/grading");
  const { answerKey, keysForPlan } =
    await import("@/modules/session-engine/answer-keys");
  const concept = {
    ...calculus.plan.concepts[0],
    question: "Evaluate the limit.",
  };
  const plan = { ...calculus.plan, concepts: [concept] };
  const calls = mockProvider(t, [JSON.stringify(limitKey)]);
  const { key, evaluations } = await reviewUnkeyed({ idx: 0, plan }, [
    { user: "student-identity", answer: "$1$", level: 4 },
  ]);
  assert.equal(evaluations[0].feedback.verdict, "Correct");
  assert.doesNotMatch(
    calls[0].messages.at(-1)!.content,
    /student-identity|confidence|"answer":/,
  );
  const answerKeys = keysForPlan(plan, {}, { concept, key });
  const other = { ...concept, options: [...concept.options].reverse() };
  const reordered = { ...plan, concepts: [other, concept] };
  assert.equal(answerKey({ plan: reordered, idx: 0, answerKeys }), undefined);
  assert.equal(
    answerKey({ plan: reordered, idx: 1, answerKeys })?.answer,
    "$1$",
  );
  assert.deepEqual(keysForPlan({ ...plan, concepts: [other] }, answerKeys), {});
});

test("Auto requires a key for choices and accepts unkeyed short answers", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const short = {
    intro: "Consider the limit.",
    question: "Explain why the rule applies.",
    options: [],
    key: null,
  };
  const calls = mockProvider(t, [
    JSON.stringify({ ...short, options: ["1", "2", "3", "4"] }),
    JSON.stringify(short),
    JSON.stringify({ solution: "Private sample", verdict: "Short" }),
    JSON.stringify({ ...short, options: ["0", "1", "2", "3"], key: limitKey }),
    JSON.stringify({ solution: "One", verdict: "B" }),
  ]);
  const free = await makeProblem(calculus, 0, "Auto", "Verification");
  assert.equal(free.key, undefined);
  assert.deepEqual(free.concept.options, []);
  const choice = await makeProblem(calculus, 0, "Auto");
  assert.match(calls[0].messages.at(-1)!.content, /"format":"Short answer"/);
  assert.match(calls[3].messages.at(-1)!.content, /"format":"Multiple choice"/);
  assert.equal(choice.key?.answer, "1");
  assert.equal(calls.length, 5);
  assert.doesNotMatch(JSON.stringify(free), /Private sample/);
});

const physics = {
  intro: "Use SI units.",
  question: "What is the kinetic energy of a 2 kg mass moving at 3 m/s?",
  options: ["3 J", "6 J", "9 J", "18 J"],
  key: { correct: "B", explanation: "Incorrect draft", hint: "Check mass." },
};
const solved = JSON.stringify({
  solution: "Half the mass times speed squared gives 9 J.",
  verdict: "C",
});

test("disagreement discards the draft and checks the replacement", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const replacement = {
    ...physics,
    question: "Find the kinetic energy for m=1 kg and v=6 m/s.",
    key: { ...physics.key, correct: "D", explanation: "The energy is 18 J." },
  };
  const calls = mockProvider(t, [
    JSON.stringify(physics),
    solved,
    JSON.stringify(replacement),
    JSON.stringify({ solution: "0.5 times 36 J", verdict: "D" }),
  ]);
  const result = await makeProblem(calculus, 0, "Multiple choice");
  assert.equal(result.key?.answer, "18 J");
  assert.equal(result.concept.question, replacement.question);
  assert.equal(calls.length, 4);
  assert.doesNotMatch(JSON.stringify(calls.slice(1)), /Incorrect draft/);
});

test("ambiguous replacements never reach the room", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const invalid = JSON.stringify({
    solution: "Insufficient data",
    verdict: "Invalid",
  });
  const short = JSON.stringify({
    intro: "Estimate.",
    question: "How fast?",
    options: [],
    key: null,
  });
  const calls = mockProvider(t, [short, invalid, short, invalid]);
  await assert.rejects(
    makeProblem(calculus, 0, "Short answer"),
    /Could not verify/,
  );
  assert.equal(calls.length, 4);
});

test("a failed solver cannot silently approve a draft", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const calls = mockProvider(t, [JSON.stringify(physics), 504]);
  await assert.rejects(makeProblem(calculus, 0, "Multiple choice"), /too long/);
  assert.equal(calls.length, 2);
});

test("DeepSeek drafts quickly even on repair and retains reasoning for the solver", async (t) => {
  const { makeProblem } = await import("@/modules/session-engine/problems");
  const original = process.env.NEBIUS_REASONING_MODEL;
  t.after(() => {
    process.env.NEBIUS_REASONING_MODEL = original;
  });
  process.env.NEBIUS_REASONING_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  const draft = { ...physics, key: { ...physics.key, correct: "C" } };
  const calls = mockProvider(t, [
    "invalid",
    JSON.stringify(draft),
    solved,
    '{"math":"ok"}',
  ]);
  await makeProblem(calculus, 0, "Multiple choice");
  await generate();
  for (const call of calls.slice(0, 2)) {
    assert.deepEqual(call.chat_template_kwargs, {
      thinking: false,
      enable_thinking: false,
    });
    assert.equal(call.reasoning_effort, undefined);
  }
  assert.equal(calls[2].chat_template_kwargs, undefined);
  assert.equal(calls[0].response_format, undefined);
  assert.match(calls[0].messages.at(-1)!.content, /Fill these fields/);
  assert.equal(calls[0].max_tokens, 800);
  assert.equal(calls[2].max_tokens, 1500);
  assert.equal(calls[2].model, process.env.NEBIUS_REASONING_MODEL + "-fast");
  assert.equal(calls[2].reasoning_effort, "low");
  assert.equal(calls[3].chat_template_kwargs, undefined);
  assert.equal(calls[3].reasoning_effort, undefined);
});

test("discard a length-limited response even when the JSON parses", async (t) => {
  const calls = mockProvider(
    t,
    ['{"math":"partial"}', '{"math":"complete"}'],
    true,
  );
  assert.deepEqual(await generate(), { math: "complete" });
  assert.equal(calls.length, 2);
});
test("route verification, grading and hints independently", async (t) => {
  const { modelId, structured } = await import("@/lib/ai/models");
  const original = process.env.NEBIUS_REASONING_MODEL;
  t.after(() => {
    process.env.NEBIUS_REASONING_MODEL = original;
    delete process.env.NEBIUS_VERIFY_MODEL;
  });
  process.env.NEBIUS_REASONING_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  process.env.NEBIUS_VERIFY_MODEL = "custom";
  assert.equal(modelId("reasoning", "verify"), "custom");
  assert.equal(modelId("fast", "hint"), "fast");
  const calls = mockProvider(t, ['{"math":"ok"}']);
  await structured(
    z.object({ math: z.string() }),
    "Review",
    {},
    null,
    "reasoning",
    { stage: "grade" },
  );
  assert.equal(calls[0].model, process.env.NEBIUS_REASONING_MODEL + "-fast");
  assert.equal(calls[0].reasoning_effort, "low");
  assert.equal(calls[0].max_tokens, 3200);
});

test("Memory uses the fast solver and requests worked answers only for unkeyed questions", async (t) => {
  const { synthesizeMemory } = await import("@/modules/memory/synthesize");
  const { keysForPlan } = await import("@/modules/session-engine/answer-keys");
  const original = process.env.NEBIUS_REASONING_MODEL;
  t.after(() => {
    process.env.NEBIUS_REASONING_MODEL = original;
  });
  process.env.NEBIUS_REASONING_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  const first = {
    name: "Speed",
    difficulty: "easy",
    intro: "",
    question: "Speed for 2 m in 1 s?",
    options: ["1", "2", "3", "4"],
  };
  const second = { ...first, question: "Define speed.", options: [] };
  const plan = {
    subject: "Physics",
    subject_tags: [],
    concepts: [first, second],
  };
  const key = {
    answer: "2",
    explanation: "Distance divided by time.",
    hint: "Private hint",
  };
  const answerKeys = keysForPlan(plan, {}, { concept: first, key });
  const note = {
    key_takeaway: "Speed measures distance per time",
    misconceptions_resolved: [],
  };
  const calls = mockProvider(t, [
    JSON.stringify({
      concepts: {
        c1: note,
        c2: { ...note, ideal_answer: "Distance per unit time." },
      },
      students: {
        s1: { strengths: [], weaknesses: [], recommended_next_topics: [] },
      },
    }),
  ]);
  const result = await synthesizeMemory(
    { plan, answerKeys, idx: 1, title: "Motion" },
    [{ user: "student-id" }],
    [],
    [],
    [],
  );
  assert.equal(result.qa_pairs[0].ideal_answer, "2\nDistance divided by time.");
  assert.equal(result.qa_pairs[1].ideal_answer, "Distance per unit time.");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, process.env.NEBIUS_REASONING_MODEL + "-fast");
  assert.equal(calls[0].reasoning_effort, "low");
  assert.equal(calls[0].max_tokens, 3100);
  const prompt = calls[0].messages.at(-1)!.content;
  assert.doesNotMatch(prompt, /Private hint|student-id/);
  const guide = prompt.split("Fill these fields with actual values:").at(-1)!;
  assert.equal(guide.match(/ideal_answer/g)?.length, 1);
  assert.doesNotMatch(guide, /peer_explanation/);
});

test("demo votes stay private and only a topic-blind writer can open chat", async (t) => {
  const { demoResponse } = await import("@/modules/demo");
  const { collectCalls } = await import("@/lib/ai/activity");
  const calls = mockProvider(t, [
    JSON.stringify({ vote: "equal", message: "Both balls land together" }),
    JSON.stringify({ vote: "heavy", message: "My prediction" }),
    JSON.stringify({ Maya: "First message", Leo: "Second message" }),
  ]);
  const outer: import("@/lib/contracts").AiCall[] = [];
  const joined = await collectCalls(outer, () =>
    demoResponse(
      { type: "join", locale: "en", index: 0 },
      AbortSignal.timeout(5000),
    ),
  );
  const { activity, ...visible } = await joined.json();
  assert.deepEqual(visible, {
    Maya: "First message",
    Leo: "Second message",
    split: true,
  });
  assert.equal(activity.length, 3);
  assert.equal(activity[0].stage, "nudge");
  assert.equal(calls.length, 3);
  for (const solver of calls.slice(0, 2)) {
    const schema = solver.response_format?.json_schema?.schema;
    assert.deepEqual(Object.keys(schema?.properties ?? {}), ["vote"]);
    const prompt = solver.messages.at(-1)!.content;
    assert.match(prompt, /Which lands first/);
    assert.doesNotMatch(prompt, /Both balls land together|My prediction/);
  }
  const writer = calls[2];
  assert.doesNotMatch(
    JSON.stringify(writer),
    /free fall|gravity|physics|kg ball|vacuum|vote|heavy|equal|split|Both balls land together|My prediction/i,
  );
  assert.deepEqual(
    JSON.parse(writer.messages.at(-1)!.content.split("\nInput: ").at(-1)!),
    { language: "English", round: 1 },
  );
  assert.deepEqual(outer, []);
});

test("only the private demo review gets the visitor's grade", async (t) => {
  const { demoResponse } = await import("@/modules/demo");
  const calls = mockProvider(t, [
    JSON.stringify({ reason: "Private reason", hint: "Private hint" }),
    JSON.stringify({ cue: "Compare", Maya: "Explanation", Leo: "Question" }),
  ]);
  const review = await demoResponse(
    {
      type: "review",
      locale: "en",
      index: 0,
      answer: "light",
      confidence: 1,
      history: [{ author: "visitor", text: "Public note" }],
      split: true,
    },
    AbortSignal.timeout(5000),
  );
  const data = await review.json();
  assert.equal(data.reason, "Private reason");
  assert.equal(data.Maya, "Explanation");
  assert.equal(calls.length, 2);
  const privatePrompt = calls[0].messages.at(-1)!.content;
  const publicPrompt = calls[1].messages.at(-1)!.content;
  assert.match(privatePrompt, /unsure/);
  assert.match(privatePrompt, /Incorrect/);
  assert.match(publicPrompt, /Public note/);
  assert.doesNotMatch(
    publicPrompt,
    /unsure|Incorrect|Private reason|Private hint|"confidence"|"prediction"/,
  );
});

test("demo Memory repairs omitted problems through the provider and never fills missing fields locally", async (t) => {
  const { demoResponse } = await import("@/modules/demo");
  const notes = {
    concepts: [
      {
        takeaway: "Insight from the first attempt",
        solution: "Worked answer one",
      },
      { takeaway: "Insight from transfer", solution: "Worked answer two" },
    ],
    strengths: ["First observation"],
    revisit: ["Second observation"],
    next: "What should we try next?",
  };
  const single = { ...notes, concepts: notes.concepts.slice(0, 1) };
  const calls = mockProvider(t, [
    JSON.stringify(single),
    JSON.stringify(notes),
    JSON.stringify(single),
    "{}",
    "{}",
  ]);
  const signal = AbortSignal.timeout(5000);
  const first = {
    type: "memory" as const,
    locale: "en" as const,
    history: [],
    answer: "equal" as const,
    confidence: 4,
    takeaways: ["My prediction"],
  };
  const both = await demoResponse({ ...first, transfer: "heavy" }, signal);
  const { activity, ...output } = await both.json();
  assert.deepEqual(output, notes);
  assert.equal(activity.length, 2);
  assert.equal(activity[0].failure, "invalid");
  assert.equal(activity[1].stage, "memory");
  const prompt = calls[0].messages.at(-1)!.content;
  assert.match(prompt, /My prediction/);
  assert.match(prompt, /3 kg ball rises higher/);
  assert.match(prompt, /Both reach the same height/);
  assert.equal(prompt.match(/Which lands first\?/g)?.length, 1);
  assert.match(prompt, /Incorrect/);
  const early = await demoResponse(first, signal);
  assert.deepEqual((await early.json()).concepts, single.concepts);
  assert.doesNotMatch(calls[2].messages.at(-1)!.content, /Which rises higher/);
  await assert.rejects(demoResponse(first, signal), /invalid response/);
  assert.equal(calls.length, 5);
});

test("the demo commits a streamed reply only when the model finishes normally", async (t) => {
  const { demoResponse } = await import("@/modules/demo");
  const { readReply } = await import("@/product/demo/client");
  let reason: string | null = "stop";
  t.mock.method(globalThis, "fetch", async () => {
    const chunk = JSON.stringify({
      id: "test",
      object: "chat.completion.chunk",
      created: 1,
      model: "fast",
      choices: [
        {
          index: 0,
          delta: { role: "assistant", content: "A model response" },
          finish_reason: reason,
        },
      ],
    });
    return new Response("data: " + chunk + "\n\ndata: [DONE]\n\n", {
      headers: { "Content-Type": "text/event-stream" },
    });
  });
  const ask = async () =>
    readReply(
      await demoResponse(
        {
          type: "chat",
          index: 0,
          locale: "en",
          speaker: "AI",
          phase: "predict",
          history: [{ author: "visitor", text: "A hint?" }],
        },
        AbortSignal.timeout(5000),
      ),
      () => {},
      () => {},
    );
  assert.equal(await ask(), "A model response");
  reason = "length";
  await assert.rejects(ask());
  reason = null;
  await assert.rejects(ask());
});
