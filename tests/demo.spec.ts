import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  demoMessageLimit,
  demoRequest,
  type DemoRequest,
} from "../src/lib/demo";
import { localeNames, messages } from "../src/lib/i18n";
import { en } from "../src/product/demo/en";

const m = messages.en;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const stage = (page: Page) => page.locator(".workspace .stage");
const options = (page: Page) => stage(page).locator(".answers input");
const ratings = (page: Page) => stage(page).locator(".cl-confidence input");
const composer = (page: Page) =>
  page.getByRole("textbox", { name: m.chat.messageLabel, exact: true });

// Only replace the demo API. Exercise the shared room components
// and the request schema, including the final frame of each streamed reply.
const welcome = {
  Maya: "Let’s each predict a landing time.",
  Leo: "Are we assuming there’s no air?",
  split: true,
};
const guide = {
  reason: "Your private feedback on the prediction.",
  hint: "Your private hint about inertia.",
  cue: "Ask in chat how mass affects the pull.",
  Maya: "What changes when we triple the mass?",
  Leo: "Should we compare force per kilogram?",
};
const privateQuestion = "Can I check my reasoning privately?";
const privateReply = "Try writing down the force on just one ball.";
const responses = {
  Maya: "Each kilogram feels the same gravitational force.",
  Leo: "How would that change in air?",
  AI: "**Compare the forces** per kilogram. $a=F/m$ ![sketch](https://example.invalid/sketch.svg)",
};
const reflection = {
  concepts: [
    {
      takeaway: "Gravity changes the speed of either ball equally each second.",
      solution: "Divide weight by mass. Both land at the same time.",
    },
    {
      takeaway: "The upward speeds decrease together.",
      solution: "The same initial speed and acceleration give equal heights.",
    },
  ],
  strengths: ["You recognized both ties."],
  revisit: ["Compare the force on each ball."],
  next: "Predict the motion of a cube dropped beside the two balls.",
};

async function mockDemo(page: Page) {
  const calls: DemoRequest[] = [];
  await page.route("**/api/demo", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    expect(request.headers()["x-colaminar"]).toBe("1");
    const input = demoRequest.parse(request.postDataJSON());
    calls.push(input);
    switch (input.type) {
      case "join":
        return route.fulfill({ json: welcome });
      case "review":
        return route.fulfill({ json: guide });
      case "followup":
        return route.fulfill({ json: { reply: privateReply } });
      case "chat": {
        const text = responses[input.speaker];
        return route.fulfill({
          contentType: "application/x-ndjson",
          body: [text.slice(0, 9), text.slice(9), null]
            .map((part) => JSON.stringify(part) + "\n")
            .join(""),
        });
      }
      case "ready":
        return route.fulfill({ json: { Maya: "Got it", Leo: "Got it" } });
      case "memory":
        return route.fulfill({
          json: {
            ...reflection,
            strengths: input.answer === "equal" ? reflection.strengths : [],
            concepts: reflection.concepts.slice(0, input.transfer ? 2 : 1),
          },
        });
      default:
        throw new Error("Unexpected demo request: " + input.type);
    }
  });
  return calls;
}

async function fits(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
}

async function answer(page: Page, choice: number, confidence: number) {
  await expect(stage(page)).toHaveAttribute("data-phase", "DIAGNOSTIC_SUBMIT");
  await expect(stage(page)).toContainText(m.stage.submittedCount(2, 3));
  await options(page).nth(choice).check();
  await ratings(page)
    .nth(confidence - 1)
    .check();
  await button(page, m.stage.submitPrivately).click();
  await expect(stage(page)).toHaveAttribute("data-phase", "PEER_EXPLAIN");
}

async function checkIn(page: Page, last: boolean) {
  await button(page, m.stage.readyForCheck).click();
  await expect(stage(page)).toHaveAttribute(
    "data-phase",
    "COMPREHENSION_CHECK",
  );
  await button(page, m.checkIns["Got it"]).click();
  await expect(stage(page)).toContainText(m.stage.checkedInCount(3, 3));
  await expect(stage(page)).not.toContainText(m.nextProblem.morePractice);
  const next = button(
    page,
    last ? m.nextProblem.finishMemory : m.nextProblem.nextConcept,
  );
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
}

async function expectMemory(page: Page, outcome: "both" | "neither") {
  const memory = page.locator(".memory-panel");
  const verdict =
    outcome === "both" ? m.verdicts.Correct : m.verdicts.Incorrect;
  await expect(memory.locator(".memory-concept-head .verdict")).toHaveText([
    verdict,
    verdict,
  ]);
  await expect(memory.locator(".memory-takeaway")).toHaveText(
    reflection.concepts.map((concept) => concept.takeaway),
  );
  await expect(memory.locator(".memory-answer")).toHaveText(
    reflection.concepts.map((concept) => concept.solution),
  );
  // AI partners' check-ins do not establish the visitor's mastery.
  await expect(memory).not.toContainText("group mastery");
  await expect(memory.getByText(m.stage.choseGotIt("3/3"))).toHaveCount(2);
  const progress = memory.locator(".memory-progress");
  if (outcome === "both")
    await expect(progress).toContainText(reflection.strengths[0]);
  else await expect(progress).not.toContainText(m.memory.strengths);
  for (const line of [...reflection.revisit, reflection.next])
    await expect(progress).toContainText(line);
  return memory;
}

test("a visitor can teach, ask privately, quote a peer, and continue from Memory", async ({
  page,
  context,
  baseURL,
}) => {
  const calls = await mockDemo(page);
  const unexpected: string[] = [];
  page.on("pageerror", (error) => unexpected.push(error.message));
  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());
    if (origin === baseURL && pathname === "/api/demo") return;
    // Next can prefetch local routes from the regular Shell.
    if (
      request.method() !== "GET" ||
      origin !== baseURL ||
      pathname.startsWith("/api/")
    )
      unexpected.push(request.method() + " " + request.url());
  });
  page.on("websocket", (socket) => unexpected.push(socket.url()));
  await page.addInitScript(() => {
    const forbid = () => {
      document.documentElement.dataset.mediaRequested = "true";
      throw new Error("No calls or microphones in the demo");
    };
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: forbid,
    });
    Object.defineProperty(window, "RTCPeerConnection", {
      value: function () {
        forbid();
      },
    });
  });
  await page.goto("/demo");
  const chat = page.getByRole("log", { name: m.chat.groupMessages });
  const roster = page.locator(".people");
  await expect(roster.locator(".person")).toHaveCount(3);
  await expect(roster).toContainText("Maya (AI)");
  await expect(roster).toContainText("Leo (AI)");
  await expect(roster.getByRole("button")).toHaveCount(0);
  await expect(page.locator(".code-pill, .voice-dock")).toHaveCount(0);
  await expect(button(page, m.room.invite)).toHaveCount(0);
  await expect(button(page, m.voice.joinVoice)).toHaveCount(0);
  await expect(chat).toContainText(welcome.Leo);
  await expect(chat).toContainText(welcome.Maya);
  expect(calls).toEqual([{ type: "join", locale: "en", index: 0 }]);
  await expect(composer(page)).toHaveAttribute(
    "maxlength",
    String(demoMessageLimit),
  );
  await accessible(page);

  const submit = button(page, m.stage.submitPrivately);
  await expect(submit).toBeDisabled();
  await options(page).first().focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(options(page).last()).toBeChecked();
  await expect(submit).toBeDisabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowLeft");
  await expect(ratings(page).last()).toBeChecked();
  await expect(stage(page)).toContainText(m.stage.submittedCount(2, 3));
  await expect(chat).not.toContainText(en.first.equal);
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(stage(page)).toHaveAttribute("data-phase", "PEER_EXPLAIN");
  await expect(
    stage(page).getByRole("heading", { name: m.stage.yourTurnExplain }),
  ).toBeVisible();
  await expect(stage(page).locator(".spotlight-cue")).toContainText(guide.cue);
  const feedback = stage(page).locator(".feedback");
  await expect(feedback.locator(".verdict")).toHaveText(m.verdicts.Correct);
  await expect(feedback).toContainText(guide.reason);
  await expect(feedback).toContainText(guide.hint);
  await expect(chat).toContainText(guide.Maya);
  await expect(chat).toContainText(guide.Leo);
  expect(calls.at(-1)).toMatchObject({
    type: "review",
    index: 0,
    answer: "equal",
    confidence: 5,
    split: true,
  });
  await feedback.getByText(m.feedback.askFollowup).click();
  await feedback.getByLabel(m.feedback.privateQuestion).fill(privateQuestion);
  await button(page, m.feedback.askPrivately).click();
  await expect(feedback).toContainText(privateReply);
  expect(calls.at(-1)).toMatchObject({
    type: "followup",
    index: 0,
    answer: "equal",
    question: privateQuestion,
    thread: [],
  });

  const explanation = "The force and the inertia both triple.";
  await composer(page).fill(explanation);
  await composer(page).press("Enter");
  await expect(chat).toContainText(explanation);
  await expect(chat).toContainText(responses.Maya);
  await expect(chat).toContainText(responses.Leo);
  expect(calls.at(-2)).toMatchObject({
    type: "chat",
    speaker: "Maya",
    phase: "discuss",
  });
  expect(calls.at(-1)).toMatchObject({
    speaker: "Leo",
    history: expect.arrayContaining([
      { author: "visitor", text: explanation },
      { author: "Maya", text: responses.Maya },
    ]),
  });

  const leo = chat.getByRole("article").filter({ hasText: responses.Leo });
  await leo.getByRole("button", { name: m.chat.replyTo("Leo (AI)") }).click();
  await button(page, m.chat.askAi).click();
  await expect(composer(page)).toHaveValue("@AI ");
  await composer(page).pressSequentially("How can we check this?");
  await composer(page).press("Enter");
  await expect(
    chat.locator(".quoted").filter({ hasText: responses.Leo }),
  ).toHaveCount(1);
  await expect(chat.locator(".rich-text strong")).toHaveText(
    "Compare the forces",
  );
  await expect(chat.locator(".katex")).toHaveCount(1);
  await expect(chat.locator("img")).toHaveCount(0);
  expect(calls.at(-1)).toMatchObject({
    speaker: "AI",
    quoted: { author: "Leo", text: responses.Leo },
  });
  const privateLines = [
    guide.reason,
    guide.hint,
    privateQuestion,
    privateReply,
  ];
  for (const text of privateLines) await expect(chat).not.toContainText(text);
  await checkIn(page, false);
  await answer(page, 1, 4);
  expect(calls.at(-2)).toEqual({ type: "join", locale: "en", index: 1 });
  expect(calls.at(-1)).toMatchObject({
    type: "review",
    index: 1,
    answer: "equal",
    confidence: 4,
  });
  await checkIn(page, true);
  const memory = await expectMemory(page, "both");
  await expect(memory).not.toContainText(privateReply);
  await expect(memory).not.toContainText(privateQuestion);
  expect(calls.at(-1)).toMatchObject({
    type: "memory",
    answer: "equal",
    confidence: 5,
    transfer: "equal",
  });
  expect(
    calls.filter((call) => call.type === "ready").map((call) => call.index),
  ).toEqual([0, 1]);
  const shared = JSON.stringify(
    calls.filter((call) => call.type !== "followup"),
  );
  for (const text of privateLines) expect(shared).not.toContain(text);
  await expect(page.locator("[data-media-requested]")).toHaveCount(0);
  expect(
    await page.evaluate(() => [sessionStorage.length, localStorage.length]),
  ).toEqual([0, 0]);
  expect(await context.cookies()).toEqual([]);
  expect(unexpected).toEqual([]);
  await memory.getByRole("link", { name: m.memory.continueFrom }).click();
  await expect(page).toHaveURL(/\/rooms\/new\?demo=free-fall$/);
  const topic = page.getByLabel(m.create.topicLabel);
  await expect(topic).toHaveValue(m.home.demoTopic);
  await topic.fill("Another topic");
  await expect(topic).toHaveValue("Another topic");
  await expect(page.getByLabel(/16 or older/)).not.toBeChecked();
});

test("peer teaching opens the composer from a hidden rail or a phone and keeps the shared draft", async ({
  page,
}) => {
  await mockDemo(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/demo");
  await button(page, m.room.hideChat).click();
  await answer(page, 2, 5);
  const explain = button(page, m.chat.explain);
  await explain.click();
  await expect(composer(page)).toBeFocused();
  const draft = "Acceleration is force divided by mass.";
  await composer(page).fill(draft);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(button(page, m.room.conversation)).toBeVisible();
  await explain.press("Enter");
  await expect(composer(page)).toBeFocused();
  await expect(composer(page)).toHaveValue(draft);
  await page.keyboard.press("Escape");
  await expect(explain).toBeFocused();
});

test("mobile dark mode uses the room chat sheet and records both incorrect choices", async ({
  page,
}) => {
  const calls = await mockDemo(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("link", { name: m.home.tryDemo }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await fits(page);
  await expect(stage(page).locator(".answers")).toHaveCSS(
    "animation-name",
    "none",
  );
  await accessible(page);
  await answer(page, 0, 1);
  expect(calls.at(-1)).toMatchObject({
    type: "review",
    index: 0,
    answer: "heavy",
    confidence: 1,
  });
  await expect(
    stage(page).getByRole("heading", {
      name: m.stage.othersTurnExplain("Maya (AI)"),
    }),
  ).toBeVisible();
  await expect(stage(page).locator(".feedback .verdict")).toHaveText(
    m.verdicts.Incorrect,
  );
  const toggle = button(page, m.room.conversation);
  await toggle.click();
  await expect(button(page, m.chat.closeConversation)).toBeFocused();
  const chat = page.getByRole("dialog").getByRole("log");
  const question = "What if I drop a paper clip instead?";
  await expect(chat).toContainText(guide.Maya);
  await composer(page).fill(question);
  await button(page, m.chat.sendMessage).click();
  await expect(chat).toContainText(question);
  await expect(chat).toContainText(responses.Maya);
  await expect(chat).toContainText(responses.Leo);
  await expect(chat.locator(".just-arrived")).toHaveCount(0);
  await fits(page);
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await checkIn(page, false);
  await answer(page, 0, 2);
  await checkIn(page, true);
  const memory = await expectMemory(page, "neither");
  expect(calls.at(-1)).toMatchObject({
    type: "memory",
    answer: "heavy",
    transfer: "light",
  });
  await accessible(page);
  await fits(page);
  const concepts = memory.locator(".memory-concept");
  for (const item of await concepts.all()) {
    await item.locator("summary").click();
    await expect(item.locator(".answers li").first()).toHaveAttribute(
      "data-result",
      "Incorrect",
    );
    await expect(item.locator('.answers [data-result="Correct"]')).toHaveCount(
      1,
    );
  }
  expect(
    calls
      .filter((input) => input.type === "review")
      .map((input) => input.answer),
  ).toEqual(["heavy", "light"]);
});

test("an incomplete Memory keeps the room open for retry and an early finish covers only the attempted question", async ({
  page,
}) => {
  const calls = await mockDemo(page);
  await page.goto("/demo");
  await answer(page, 2, 4);
  const finish = async () => {
    await button(page, m.room.endSession).click();
    await button(page, m.room.endConfirm).click();
  };
  await page.route(
    "**/api/demo",
    async (route) => {
      if (route.request().postDataJSON().type !== "memory")
        return route.fallback();
      await route.fulfill({
        json: {
          takeaway: "Incomplete provider response",
          next: reflection.next,
        },
      });
    },
    { times: 1 },
  );
  await finish();
  await expect(page.locator(".study [role=alert]")).toContainText(
    en.unavailable,
  );
  await expect(page.locator(".memory-panel")).toHaveCount(0);
  await expect(stage(page)).toHaveAttribute("data-phase", "PEER_EXPLAIN");
  await finish();
  await expect(page.locator(".memory-concept")).toHaveCount(1);
  await expect(page.locator(".memory-takeaway")).toHaveText(
    reflection.concepts[0].takeaway,
  );
  expect(calls.at(-1)).toMatchObject({ type: "memory", answer: "equal" });
  expect(calls.at(-1)).not.toHaveProperty("transfer");
});

test("refresh cancels the previous conversation, and the wordmark exits the room", async ({
  page,
}) => {
  const calls = await mockDemo(page);
  await page.goto("/demo");
  const chat = page.getByRole("log");
  await expect(chat).toContainText(welcome.Maya);
  await options(page).nth(1).check();
  await ratings(page).nth(2).check();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);

  const gate = Promise.withResolvers<void>();
  await page.route(
    "**/api/demo",
    async (route) => {
      await gate.promise;
      await route.fallback();
    },
    { times: 1 },
  );
  const pending = page.waitForRequest("**/api/demo");
  await composer(page).fill("Can you give me a hint?");
  await composer(page).press("Enter");
  const request = await pending;
  await expect(chat).toContainText(m.chat.thinking);
  await expect(button(page, m.stage.submitPrivately)).toBeDisabled();
  await page.reload();
  await expect(chat).toContainText(welcome.Maya);
  gate.resolve();
  await expect.poll(() => request.failure()).not.toBeNull();
  await expect(stage(page).locator("input:checked")).toHaveCount(0);
  await expect(button(page, m.stage.submitPrivately)).toBeDisabled();
  await expect(chat).not.toContainText(responses.Maya);

  await options(page).nth(1).check();
  await ratings(page).nth(2).check();
  await page.locator(".cl-lang-trigger").click();
  await button(page, localeNames.de).click();
  await expect(options(page).nth(1)).toBeChecked();
  await expect(ratings(page).nth(2)).toBeChecked();
  await button(page, messages.de.stage.submitPrivately).dblclick();
  await expect(stage(page)).toHaveAttribute("data-phase", "PEER_EXPLAIN");
  await expect(stage(page).locator(".choice-mark")).toHaveText([
    messages.de.stage.choseIncorrectly,
    messages.de.stage.correctChoice,
  ]);
  expect(calls.filter((call) => call.type === "review")).toEqual([
    expect.objectContaining({ locale: "de", answer: "light", confidence: 3 }),
  ]);
  await page.reload();
  await expect(chat).toContainText(welcome.Maya);
  expect(calls.at(-1)).toMatchObject({ type: "join", index: 0, locale: "de" });
  await page.setViewportSize({ width: 320, height: 700 });
  await fits(page);
  await button(page, messages.de.nav.menuToggle).click();
  await page.locator(".cl-lang-trigger").click();
  await button(page, localeNames.zh).click();
  await expect(button(page, messages.zh.stage.submitPrivately)).toBeVisible();
  await fits(page);
  await page.getByRole("link", { name: messages.zh.nav.homeLabel }).click();
  await expect(
    page.getByRole("link", { name: messages.zh.home.tryDemo }),
  ).toBeVisible();
  await expect(page.locator(".workspace")).toHaveCount(0);
});

test("a truncated second reply keeps the first and allows a direct retry", async ({
  page,
}) => {
  const calls = await mockDemo(page);
  await page.goto("/demo");
  const chat = page.getByRole("log");
  await expect(chat).toContainText(welcome.Maya);
  let truncated = false;
  await page.route("**/api/demo", (route) => {
    if (truncated || route.request().postDataJSON().speaker !== "Leo")
      return route.fallback();
    truncated = true;
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: JSON.stringify("Unfinished sentence") + "\n",
    });
  });
  await composer(page).fill("Does the height matter?");
  await composer(page).press("Enter");
  await expect(page.locator(".study [role=alert]")).toContainText(
    en.unavailable,
  );
  await expect(chat).not.toContainText("Unfinished sentence");
  await expect(chat).toContainText(responses.Maya);
  await composer(page).fill("Leo, what do you think?");
  await composer(page).press("Enter");
  await expect(chat).toContainText(responses.Leo);
  await expect(chat.getByText(responses.Maya)).toHaveCount(1);
  expect(
    calls.filter((call) => call.type === "chat").map((call) => call.speaker),
  ).toEqual(["Maya", "Leo"]);
});

test("the local demo rejects invalid requests and reports unavailable AI in the app shell", async ({
  request,
  page,
}) => {
  const headers = { "x-colaminar": "1" };
  const join = { type: "join", locale: "en", index: 0 };
  const invalid = await request.post("/api/demo", {
    headers,
    data: { ...join, topic: "A different topic" },
  });
  expect(invalid.status()).toBe(400);
  const offline = await request.post("/api/demo", { headers, data: join });
  expect(offline.status()).toBe(503);
  await page.goto("/demo");
  await expect(page.locator(".study [role=alert]")).toContainText(
    en.unavailable,
  );
  await expect(page.getByRole("log").getByRole("article")).toHaveCount(0);
  await mockDemo(page);
  await options(page).first().check();
  await ratings(page).last().check();
  await button(page, m.stage.submitPrivately).click();
  await expect(stage(page)).toHaveAttribute("data-phase", "PEER_EXPLAIN");
  await expect(page.locator(".study [role=alert]")).toHaveCount(0);
});
