import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const headers = { "X-Colaminar": "1" };
const call = (page: Page, path: string, data = {}) =>
  page.request.post("/api/" + path, { headers, data });

test("problem count, full-stage preparation, elapsed time and lettered choices", async ({
  page,
}) => {
  await page.goto("/rooms/new");
  await page.getByLabel("Display name").fill("Host");
  await page.getByLabel(/16 or older/).check();
  await page.getByLabel(/What do you/).fill("Mechanics");
  await page.getByLabel("Number of problems").fill("5");
  await page.getByLabel("Problem format").selectOption("Multiple choice");
  await button(page, "Create room").click();
  await expect(page.locator(".agenda > li")).toHaveCount(5);
  const timer = page.getByRole("timer");
  await expect(timer).toHaveCount(0);
  const release = Promise.withResolvers<void>();
  await page.route(
    "**/rooms/*/advance",
    async (route) => {
      await release.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await button(page, "Start session").click();
  const panel = page.locator(".stage");
  const waves = panel.locator(".currents");
  await expect(waves).toBeVisible();
  expect((await waves.boundingBox())!.height).toBeGreaterThanOrEqual(
    (await panel.boundingBox())!.height - 3,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(waves.locator("g").first()).toHaveCSS("animation-name", "none");
  release.resolve();
  await expect(timer).toHaveText(/^(?!00:00)\d{2}:\d{2}$/);
  await page.reload();
  await expect(timer).toHaveText(/^(?!00:00)\d{2}:\d{2}$/);
  const letters = panel.locator(".choice-letter");
  await expect(letters).toHaveText(["A", "B", "C", "D"]);
  await expect(page.getByText(/Preview only/)).toBeVisible();
  await expect(panel.locator(".phase-rail li")).toHaveCount(3);
  const open = button(page, "Open private answers");
  const width = await open.evaluate((el) => getComputedStyle(el).width);
  const opening = Promise.withResolvers<void>();
  await page.route(
    "**/rooms/*/advance",
    async (route) => {
      await opening.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await open.click();
  await expect(open).toBeDisabled();
  await expect(page.locator('button[aria-busy="true"]')).toHaveCount(1);
  await expect(open).toHaveCSS("width", width);
  const loader = open.locator(".cl-button-loader");
  const animation = () =>
    loader.evaluate((el) => getComputedStyle(el, "::after").animationName);
  await expect(loader).toBeVisible();
  expect(await animation()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(animation).toBe("cl-loading");
  opening.resolve();
  await expect(loader).toHaveCount(0);
  await expect(letters).toHaveText(["A", "B", "C", "D"]);
  await page.getByLabel("Check a limiting case").check();
  await expect(
    page.getByText("Choose your confidence to submit."),
  ).toBeVisible();
  await page.getByRole("radio", { name: "4", exact: true }).check();
  await page.reload();
  await expect(page.getByLabel("Check a limiting case")).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "4", exact: true }),
  ).toBeChecked();
  await expect(panel.locator(".question")).toBeInViewport();
  await expect(button(page, "Join voice")).toBeInViewport();
  await button(page, "Submit privately").click();
  await expect(button(page, "Got it")).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter((key) =>
        key.startsWith("colaminar:answer:"),
      ),
    ),
  ).toEqual([]);
  await expect(page.getByText(/Choose how well/)).toBeVisible();
});

test("Script, two private students, voice, peer teaching, claim and continue", async ({
  page: host,
  browser,
}) => {
  const student = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const errors: string[] = [];
  for (const page of [host, student])
    page.on("pageerror", (error) => errors.push(error.message));
  const paper = await browser.newPage();
  await paper.setContent(
    "<h1>Conservation of energy</h1><p>Energy stays constant in an isolated system.</p>",
  );
  const buffer = await paper.pdf();
  await paper.close();
  await host.goto("/");
  await host.getByText("Create a room").click();
  await host.getByText("Add study materials").click();
  await expect(
    host.getByText(/PDF, Word or photos, up to 6 files/),
  ).toBeVisible();
  await host.getByLabel("Display name").fill("Maya");
  await host.getByLabel(/16 or older/).check();
  await host.getByLabel(/What do you/).fill("Energy");
  const picker = host.getByLabel("Scripts and worksheets (optional)", {
    exact: true,
  });
  await picker.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(picker).toHaveAccessibleDescription(/bad\.txt/);
  await host
    .locator("input[type=file]")
    .setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer });
  await button(host, "Remove bad.txt").click();
  await expect(picker).toHaveAttribute("aria-invalid", "false");
  await expect(button(host, "Remove notes.pdf")).toBeVisible();
  // The browser extracts the text. The topic check keeps the page on energy.
  await button(host, "Create room").click();
  await expect(host.getByText("notes.pdf · 1 of 1 pages used")).toBeVisible({
    timeout: 18000,
  });
  const code = host.url().split("/").at(-1)!;
  const room = "rooms/" + code + "/";
  await student.goto("/");
  await student.getByLabel("Room code").fill(code.toLowerCase());
  await button(student, "Join room").click();
  await student.getByLabel("Display name").fill("Alex");
  await student.getByLabel(/16 or older/).check();
  let joins = 0;
  student.on("request", (request) => {
    if (request.url().endsWith("/api/" + room + "join")) joins++;
  });
  await button(student, "Join room").click();
  await expect(student.getByText("Alex (you)")).toBeVisible();
  await expect(host.getByText("Students (2)")).toBeVisible();
  expect(joins).toBe(1);
  expect((await call(student, room + "advance", { version: 0 })).status()).toBe(
    403,
  );
  for (const page of [host, student]) {
    await button(page, "Join voice").click();
    await button(page, "Unmute microphone").click();
    await expect(button(page, "Mute microphone")).toBeVisible();
  }
  await expect
    .poll(
      async () =>
        (await (await call(student, room + "view")).json()).signals.length +
        (await (await call(host, room + "view")).json()).signals.length,
    )
    .toBeGreaterThanOrEqual(2);
  for (const page of [student, host]) {
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll("audio")).some(
            (el) => el.currentTime > 0 && !el.paused,
          ),
        ),
      )
      .toBe(true);
  }
  // Transcription runs on the device. The test server uses the simulated engine.
  await button(host, "Transcription off").click();
  await button(host, "Enable transcription").click();
  await expect(button(host, "Transcription on")).toBeVisible();
  expect(await host.evaluate(() => crossOriginIsolated)).toBe(true);
  await host
    .getByRole("group", { name: "Speech language" })
    .getByRole("button", { name: "Deutsch" })
    .click();
  await expect(student.getByText("Speech language · Deutsch")).toBeVisible();
  await expect(button(host, "Transcription on")).toBeVisible();
  expect(
    (await call(student, room + "language", { language: "en" })).status(),
  ).toBe(403);
  expect(await (await call(student, room + "view")).text()).not.toContain(
    "Simulated speech",
  );
  await button(host, "Mute microphone").click();
  await expect(button(host, "Transcription off")).toBeVisible();
  await button(student, "Leave voice").click();
  await button(host, "Leave voice").click();
  await host.getByLabel("Message", { exact: true }).fill("Ready to start?");
  await button(host, "Send message").click();
  await expect(button(student, "Conversation")).toHaveAccessibleDescription(
    "1 new message",
  );
  await button(student, "Conversation").click();
  await expect(student.locator(".unread-dot")).toHaveCount(0);
  await expect(student.locator("dialog.chat")).toHaveJSProperty("open", true);
  await student.getByLabel("Message", { exact: true }).fill("@AI hint?");
  await button(student, "Send message").click();
  await expect(host.getByText(/Try a simple case/)).toBeVisible();
  await button(student, "Close conversation").click();
  await button(host, "Start session").click();
  await button(host, "Open private answers").click();
  for (const [page, value, confidence] of [
    [host, "Private reasoning example", 5],
    [student, "I don't know", 1],
  ] as const) {
    await page.locator(".stage textarea").fill(value);
    await page.getByRole("radio", { name: String(confidence) }).check();
    await button(page, "Submit privately").click();
    if (page === host) {
      await expect(student.getByText("1/2 submitted")).toBeVisible();
      expect(await (await call(student, room + "view")).text()).not.toContain(
        value,
      );
    }
  }
  await expect(student.getByText("Maya’s turn")).toBeVisible();
  await button(host, "Ready for check").click();
  await button(student, "Still fuzzy").click();
  await button(host, "Got it").click();
  await expect(host.getByText(/2\/2 checked in/)).toBeVisible();
  await button(host, "Next concept").click();
  await button(host, "Continue anyway").click();
  await expect(host.getByText(/From your notes: Conservation/)).toBeVisible();
  await button(host, "End session").click();
  await button(host, "End and generate Memory").click();
  await expect(student.getByText("Your progress")).toBeVisible();
  await expect(host.getByText("Your progress")).toBeVisible();
  for (const page of [host, student])
    await expect(page.getByText("Your discussion")).toBeVisible();
  await expect(host.locator(".memory-header")).toBeVisible();
  await expect(host.getByText("1/2 selected “Got it”")).toBeVisible();
  await expect(host.getByRole("main")).not.toContainText("group mastery");
  await expect(host.locator(".memory-header .study-lens")).toHaveCount(0);
  const id = host.url().split("/").at(-1)!;
  const [record] = await (await call(host, "memory/" + id)).json();
  const [partner] = await (await call(student, "memory/" + id)).json();
  expect(record.reviews.c1.answer).toBe("Private reasoning example");
  expect(partner.reviews.c1.answer).toBe("I don't know");
  expect(JSON.stringify(partner.reviews)).not.toContain(
    "Private reasoning example",
  );
  expect(record.summary.participant_profiles).toHaveLength(1);
  expect(record.summary.concepts_covered[0].group_mastery_score).toBe(0.5);
  expect(record.summary.concepts_covered[0].check_in_count).toBe(2);
  expect(record.summary.concepts_covered[1].check_in_count).toBe(0);
  expect((await call(student, "memory")).status()).toBe(403);
  await host.getByText("Claim account to save").click();
  await host.getByLabel("Email").fill("test" + Date.now() + "@example.org");
  await host
    .getByLabel("Password", { exact: true })
    .fill("only-for-local-testing");
  await button(host, "Claim account").click();
  await expect(host.getByText("Continue from this Memory")).toBeVisible();
  await expect(button(host, "Export JSON")).toHaveCount(0);
  await expect(button(host, "Markdown")).toHaveCount(0);
  await host.getByText("Continue from this Memory").click();
  await expect(host.getByRole("checkbox", { name: "Energy" })).toBeChecked();
  await host.getByLabel(/What do you/).fill("Potential energy");
  await button(host, "Create room").click();
  await expect(button(host, "Start session")).toBeVisible();
  await host.getByLabel("Settings", { exact: true }).click();
  await host.getByRole("switch", { name: "Allow use for AI training" }).click();
  await button(host, "Save settings").click();
  await expect(host.getByText("Settings saved")).toBeVisible();
  await button(host, "Delete account").click();
  await button(host, "Delete account and data").click();
  await expect(host.getByText("Study together.")).toBeVisible();
  expect((await call(host, "me").then((res) => res.json())).me).toBeNull();
  await student.close();
  expect(errors).toEqual([]);
});

test("eight seats, concurrent host actions and a full solo agenda", async ({
  page,
  playwright,
}) => {
  await page.goto("/");
  await call(page, "auth", { action: "guest", name: "Host" });
  async function create() {
    const res = await page.request.post("/api/rooms", {
      headers,
      multipart: { topic: "Orbital mechanics" },
    });
    expect(res.ok()).toBeTruthy();
    return "rooms/" + (await res.json()).code + "/";
  }
  const full = await create();
  for (let i = 1; i <= 8; i++) {
    const peer = await playwright.request.newContext();
    await peer.post("/api/auth", {
      headers,
      data: { action: "guest", name: "Member " + i },
    });
    const result = await peer.post("/api/" + full + "join", {
      headers,
      data: {},
    });
    expect(result.status()).toBe(i === 8 ? 400 : 200);
    await peer.dispose();
  }
  const path = await create();
  const results = await Promise.all(
    [0, 1].map(() => call(page, path + "advance", { version: 0 })),
  );
  expect(results.map((x) => x.status()).sort()).toEqual([200, 409]);
  const view = async () => await (await call(page, path + "view")).json();
  for (let i = 0; i < 3; i++) {
    const intro = await view();
    expect(intro.phase).toBe("CONCEPT_INTRO");
    expect(intro.index).toBe(i);
    await call(page, path + "advance", { version: intro.version });
    await call(page, path + "answer", {
      version: intro.version + 1,
      answer: "I don't know",
      level: 1,
    });
    const solo = await view();
    expect(solo.phase).toBe("COMPREHENSION_CHECK");
    expect(solo.spotlight).toBeNull();
    expect(solo.personal.feedback.verdict).toBe("Self-review");
    await call(page, path + "check", {
      version: solo.version,
      check: "Still fuzzy",
      takeaway: "",
    });
    await call(page, path + "advance", {
      version: solo.version,
      override: true,
    });
  }
  const completed = await view();
  expect(completed.phase).toBe("COMPLETED");
  expect(completed.memoryId).toBeTruthy();
});
test("mobile pages fit in dark mode and local accounts survive sign-out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const fit = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  await page.goto("/auth");
  await button(page, "Sign up").click();
  const email = "local" + Date.now() + "@example.org";
  await page.getByLabel("Display name").fill("Ada");
  await page.getByLabel(/16 or older/).check();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("local-user-test");
  await fit();
  await button(page, "Sign up").last().click();
  await expect(
    page.getByText("Finish your first session", { exact: false }),
  ).toBeVisible();
  await fit();
  await page.goto("/settings");
  await button(page, "Sign out").click();
  await expect(page.getByText("Study together.")).toBeVisible();
  await fit();
  await page.goto("/auth");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("local-user-test");
  await button(page, "Sign in").last().click();
  await page.getByText("Create a room").click();
  await page.getByLabel(/What do you/).fill("Differential equations");
  await fit();
  await button(page, "Create room").click();
  await expect(button(page, "Start session")).toBeVisible();
  await fit();
  await button(page, "Conversation").click();
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await fit();
});

test("Exam agenda, private feedback, check-in gates and on-demand verification", async ({
  page: host,
  browser,
}) => {
  const peer = await browser.newPage();
  await host.setViewportSize({ width: 390, height: 844 });
  await host.goto("/rooms/new");
  await host.getByLabel("Display name").fill("Host");
  await host.getByLabel(/16 or older/).check();
  await host.getByLabel(/What do you/).fill("Mechanics");
  await button(host, "Exam").click();
  await host.getByLabel("Problem format").selectOption("Multiple choice");
  await button(host, "Create room").click();
  await button(host, "Edit agenda").click();
  await host
    .getByLabel("Concept name")
    .first()
    .fill("Kinetic energy \\(E_k\\)");
  await button(host, "Move concept 1 down").click();
  await button(host, "Remove concept 1").click();
  await button(host, "Save agenda").click();
  await expect(host.locator(".stage .katex")).toBeVisible();
  expect(
    await host.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const path = "rooms/" + host.url().split("/").at(-1) + "/";
  const view = async (page = host) =>
    await (await call(page, path + "view")).json();
  await peer.goto("/");
  await call(peer, "auth", { action: "guest", name: "Partner" });
  await call(peer, path + "join");
  expect(
    (
      await call(peer, path + "agenda", {
        version: (await view()).version,
        items: [{ name: "Other", difficulty: "hard" }],
      })
    ).status(),
  ).toBe(403);
  await button(host, "Start session").click();
  await button(host, "Open private answers").click();
  await host.getByLabel("Check a limiting case").check();
  await host.getByRole("radio", { name: "4", exact: true }).check();
  await button(host, "Submit privately").click();
  await expect(host.getByText("1/2 submitted")).toBeVisible();
  const before = await view();
  expect(before.personal).toBeUndefined();
  for (const snapshot of [before, await view(peer)]) {
    expect(JSON.stringify(snapshot)).not.toMatch(
      /answerKeys|correctAnswer|answer_keys|known result|simplest possible case|"correct"|"explanation"|"hint"/i,
    );
    expect(snapshot.spotlight).toBeNull();
  }
  expect(
    (await call(host, path + "advance", { version: before.version })).ok(),
  ).toBeFalsy();
  expect(
    (await call(peer, path + "chat", { text: "@AI hint?" })).ok(),
  ).toBeFalsy();
  await call(peer, path + "answer", {
    version: before.version,
    level: 2,
    answer: "Repeat the definition",
  });
  await expect(host.getByText("Your feedback")).toBeVisible();
  const reviewed = await view();
  expect(reviewed.version).toBe(before.version + 1);
  expect(reviewed.personal.feedback.verdict).toBe("Correct");
  await expect(host.locator('.answers [data-result="Correct"]')).toContainText(
    "Your answer is correct",
  );
  await expect(host.locator('.answers [data-result="Incorrect"]')).toHaveCount(
    0,
  );
  expect(reviewed.spotlight.explainer).toBe(reviewed.host);
  expect((await view(peer)).personal.feedback.verdict).toBe("Incorrect");
  await host.getByText("Ask a private follow-up").click();
  await host.getByLabel("Private question").fill("private message here");
  await button(host, "Ask privately").click();
  await expect(host.getByText(/Compare your first step/)).toBeVisible();
  // A successful ready response should unlock the choices even if the
  // follow-up snapshot is still in flight.
  const releaseView = Promise.withResolvers<void>();
  await host.route("**/rooms/*/view", async (route) => {
    await releaseView.promise;
    await route.continue();
  });
  try {
    await button(host, "Ready for check").click();
    for (const label of ["Got it", "Still fuzzy", "Need another example"])
      await expect(button(host, label)).toBeEnabled();
  } finally {
    releaseView.resolve();
    await host.unrouteAll({ behavior: "wait" });
  }
  await host.getByText("Revise your answer").click();
  await host.getByLabel("Revised answer").fill("private revision here");
  await button(host, "Submit revision").click();
  await expect(host.getByText("Your revision", { exact: true })).toBeVisible();
  const checks = await view();
  expect(checks.personal.revision.answer).toBe("private revision here");
  expect(JSON.stringify(await view(peer))).not.toMatch(
    /private (revision|message) here/,
  );
  await host.getByLabel("Takeaway (optional)").fill("First takeaway");
  const saving = Promise.withResolvers<void>();
  await host.route(
    "**/rooms/*/check",
    async (route) => {
      await saving.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await host.getByText("Ask a private follow-up").click();
  const ask = button(host, "Ask privately");
  await expect(ask).toBeDisabled();
  await host
    .getByLabel("Private question")
    .fill("What matters most in momentum?");
  await button(host, "Still fuzzy").click();
  await expect(ask).toBeEnabled();
  await ask.click();
  await expect(
    host.getByText("What matters most in momentum?", { exact: true }),
  ).toBeVisible();
  await expect(host.getByLabel("Private question")).toHaveValue("");
  saving.resolve();
  await expect(host.getByText(/Check-in saved/)).toBeVisible();
  await host.route(
    "**/rooms/*/check",
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: "Could not save your edit." },
      }),
    { times: 1 },
  );
  await host.getByLabel("Takeaway (optional)").fill("Private takeaway edit");
  await expect(host.getByText(/Check-in not saved/)).toBeVisible();
  expect((await view()).takeaway).toBe("First takeaway");
  await button(host, "Retry saving").click();
  await expect
    .poll(async () => (await view()).takeaway)
    .toBe("Private takeaway edit");
  expect(JSON.stringify(await view(peer))).not.toContain(
    "Private takeaway edit",
  );
  await host.reload();
  await expect(host.getByLabel("Takeaway (optional)")).toHaveValue(
    "Private takeaway edit",
  );
  await expect(host.getByText(/1\/2 checked in/)).toBeVisible();
  expect(
    (
      await call(host, path + "advance", {
        version: checks.version,
        override: true,
      })
    ).ok(),
  ).toBeFalsy();
  await call(peer, path + "check", {
    version: checks.version,
    check: "Got it",
    takeaway: "",
  });
  expect(
    (await call(host, path + "advance", { version: checks.version })).ok(),
  ).toBeFalsy();
  await host.getByText("More practice options").click();
  await button(host, "Explain differently").click();
  await expect(host.getByText(/Try drawing/)).toBeVisible();
  // The room poll can see the committed transition before its HTTP response arrives.
  const releaseReady = Promise.withResolvers<void>();
  await host.route(
    "**/rooms/*/ready",
    async (route) => {
      const response = await route.fetch();
      await releaseReady.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await button(host, "Ready for check").click();
  try {
    await expect(host.getByText(/0\/2 checked in/)).toBeVisible();
    await expect(button(host, "Got it")).toBeEnabled({ timeout: 2000 });
    await button(host, "Got it").click();
    await expect(host.getByText(/1\/2 checked in/)).toBeVisible();
  } finally {
    releaseReady.resolve();
  }
  await call(peer, path + "check", {
    version: (await view()).version,
    check: "Got it",
    takeaway: "",
  });
  await expect(host.getByText(/2\/2 checked in/)).toBeVisible();
  await host.getByText("More practice options").click();
  await host.getByLabel("Problem format").selectOption("Short answer");
  await button(host, "Verify understanding").click();
  await expect(host.getByText(/in a new setting/)).toBeVisible();
  const next = await view();
  expect(next.plan.concepts).toHaveLength(3);
  expect(next.plan.concepts[1].practice).toBe("Verification");
  expect(next.answered).toBe(false);
  await peer.close();
});

test("host can replace an incomplete saved question before opening answers", async ({
  page,
}) => {
  await page.goto("/");
  await call(page, "auth", { action: "guest", name: "Host" });
  const created = await page.request.post("/api/rooms", {
    headers,
    multipart: { topic: "L'Hopital's Rule", format: "Multiple choice" },
  });
  const { code } = await created.json();
  const path = "rooms/" + code;
  await call(page, path + "/advance", { version: 0 });
  const initial = await (await call(page, path + "/view")).json();
  await page.route("**/api/" + path + "/view", async (route) => {
    const response = await route.fetch();
    const view = await response.json();
    if (view.version === initial.version)
      view.plan.concepts[0].question =
        "What is the value of" + " $".repeat(1190);
    await route.fulfill({ response, json: view });
  });
  await page.goto("/" + path);
  await expect(
    page.getByText("Part of this problem is missing."),
  ).toBeVisible();
  await expect(button(page, "Open private answers")).toHaveCount(0);
  await expect(page.locator(".stage .katex")).toHaveCount(0);
  await button(page, "Regenerate problem").click();
  await expect(page.locator(".stage ol li")).toHaveCount(4);
  await button(page, "Open private answers").click();
  await expect(page.getByText("Choose one answer")).toBeVisible();
});

test("solo multiple choice goes straight to feedback and check-in, even after an agenda reorder", async ({
  page,
}) => {
  await page.goto("/");
  await call(page, "auth", { action: "guest", name: "Solo" });
  const result = await page.request.post("/api/rooms", {
    headers,
    multipart: { topic: "Limits", format: "Multiple choice" },
  });
  const path = "rooms/" + (await result.json()).code;
  const view = async () => (await call(page, path + "/view")).json();
  await call(page, path + "/problem", {
    version: 0,
    kind: "Replace",
    index: 1,
    format: "Multiple choice",
  });
  const lobby = await view();
  expect(lobby.plan.concepts[1].options).toHaveLength(4);
  expect(JSON.stringify(lobby)).not.toMatch(
    /answerKeys|known result|simplest possible case/,
  );
  const [first, prepared] = lobby.plan.concepts;
  await call(page, path + "/agenda", {
    version: lobby.version,
    items: [prepared, first],
  });
  await call(page, path + "/advance", { version: (await view()).version });
  await call(page, path + "/advance", { version: (await view()).version });
  const question = await view();
  expect(question.plan.concepts[0].name).toBe(prepared.name);
  await page.goto("/" + path);
  await page.getByLabel("Repeat the definition").check();
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await button(page, "Submit privately").click();
  await expect(page.getByText("Incorrect", { exact: true })).toBeVisible();
  await expect(button(page, "Got it")).toBeVisible();
  const graded = await view();
  expect(graded.phase).toBe("COMPREHENSION_CHECK");
  expect(graded.version).toBe(question.version + 1);
  expect(graded.spotlight).toBeNull();
  await expect(page.locator('.answers [data-result="Correct"]')).toContainText(
    "Check a limiting case",
  );
  await expect(
    page.locator('.answers [data-result="Incorrect"]'),
  ).toContainText("Repeat the definition");
  await expect(page.locator(".answers li:not([data-result])")).toHaveCount(2);
  expect(graded.personal.feedback.reason).toContain("known result");
  await page.getByText("Revise your answer").click();
  await page.getByLabel("Revised answer").fill("Check a limiting case");
  await button(page, "Submit revision").click();
  await expect(page.getByText("Correct", { exact: true })).toBeVisible();
  await button(page, "Still fuzzy").click();
  await expect(button(page, "Try a simpler problem")).toBeVisible();
  await expect(button(page, "Ask a partner")).toHaveCount(0);
  await call(page, path + "/end", { version: graded.version });
  const completed = await view();
  const [record] = await (
    await call(page, "memory/" + completed.memoryId)
  ).json();
  expect(record.summary.qa_pairs[0].ideal_answer).toContain(
    "Check a limiting case",
  );
  expect(record.summary.peer_explanations).toHaveLength(0);
  expect(record.reviews.c1.answer).toBe("Repeat the definition");
  expect(record.summary).not.toHaveProperty("reviews");
  await page.goto("/memory/" + completed.memoryId);
  await button(page, "AI activity").click();
  await expect(page.getByRole("dialog")).toContainText(
    "No AI responses recorded",
  );
  await page.keyboard.press("Escape");
  await page.locator(".memory-disclosure summary").first().click();
  await expect(
    page.locator('.answers [data-result="Incorrect"]'),
  ).toContainText("Your answer is incorrect");
  await expect(page.locator('.answers [data-result="Correct"]')).toContainText(
    "Correct answer",
  );
  await expect(page.locator(".memory-qa .verdict")).toHaveText("Correct");
});

test("motion responds to input, stays quiet in private work and respects reduced motion", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const play = page.locator(".home-demo .demo-play");
  await page.mouse.move(0, 0);
  await expect(play).toHaveCSS("transform", "none");
  await page.locator(".home-demo").hover();
  await expect(play).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
  await page.mouse.move(0, 0);
  await expect(play).toHaveCSS("transform", "none");
  await page.screenshot({ path: testInfo.outputPath("day.png") });
  await button(page, "Dark").click();
  const thumb = page.locator(".cl-mode .cl-thumb");
  await expect
    .poll(async () => {
      const target = await button(page, "Dark").boundingBox();
      const selected = await thumb.boundingBox();
      return (
        Math.abs(selected!.x - target!.x) +
        Math.abs(selected!.width - target!.width)
      );
    })
    .toBeLessThan(1);
  await page.screenshot({ path: testInfo.outputPath("night.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".home-demo").hover();
  await expect(play).toHaveCSS("transition-duration", "0s");
  await expect(play).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByText("Create a room").click();
  await page.getByLabel("Display name").fill("Host");
  await page.getByLabel(/16 or older/).check();
  await page.getByLabel(/What do you/).fill("Dynamics");
  await page.getByLabel("Problem format").selectOption("Multiple choice");
  await button(page, "Create room").click();
  await button(page, "Start session").click();
  await button(page, "Open private answers").click();
  await expect(page.locator(".stage")).toHaveAttribute(
    "data-phase",
    "DIAGNOSTIC_SUBMIT",
  );
  // Private work has no ambient motion, even while the pointer is active.
  await page.mouse.move(200, 150);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.effect?.getTiming().iterations === Infinity,
            ).length,
      ),
    )
    .toBe(0);
  await page.getByLabel("Check a limiting case").check();
  await expect(page.getByLabel("Check a limiting case")).toBeChecked();
  await page.screenshot({
    path: testInfo.outputPath("room.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Conversation").click();
  await expect(button(page, "Close conversation")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  expect(
    await page.evaluate(
      () =>
        document.activeElement === document.body ||
        !!document.activeElement?.closest("dialog.chat"),
    ),
  ).toBe(true);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(button(page, "Conversation")).toBeFocused();
  await expect(page.locator(".chat")).toBeHidden();
  await expect(page.getByLabel("Check a limiting case")).toBeChecked();
});

test("the home page shows the deployment and release in the footer", async ({
  page,
}) => {
  for (const [deployment, width, language, title, firstChange] of [
    ["Staging", 375, "English", "Version history", "demo mode"],
    ["Production", 1440, "Deutsch", "Versionsverlauf", "Demomodus"],
    ["Staging", 375, "中文 (普通话)", "版本历史", "演示模式"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/config", async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      expect(config.version).toMatch(/^\d+\.\d+\.\d+$/);
      await route.fulfill({
        response,
        json: { ...config, deployment, ai: true },
      });
    });
    await page.goto("/");
    const release = page.getByRole("contentinfo").locator(".release");
    await expect(release).toHaveText(deployment + " v1.4.0");
    await release.scrollIntoViewIfNeeded();
    await expect(release).toBeInViewport();
    if (language !== "English") {
      await page.locator(".cl-lang-trigger").click();
      await button(page, language).click();
    }
    await release.click();
    const dialog = page.getByRole("dialog", {
      name: title,
    });
    await expect(dialog.getByRole("heading", { level: 3 })).toHaveText([
      "v1.4.0",
      "v1.3.1",
      "v1.3.0",
      "v1.2.0",
      "v1.1.0",
      "v1.0.0",
    ]);
    const releases = dialog.getByRole("list");
    await expect(releases.first().getByRole("listitem").first()).toContainText(
      firstChange,
    );
    await expect(releases.first()).toContainText("Orbit");
    await expect(releases.nth(1)).toContainText(/token/i);
    const changes = releases.nth(2).getByRole("listitem");
    await expect(changes).toHaveCount(9);
    await expect(changes.nth(7)).toContainText(/iframe/i);
    await expect(changes.nth(7)).toContainText("Merry Shipmas");
    await page.keyboard.press("Escape");
    await expect(release).toBeFocused();
    await page.unroute("**/api/config");
  }
});

test("AI activity shows response measurements in a compact German room", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  await call(page, "auth", { action: "guest", name: "Guest" });
  const created = await page.request.post("/api/rooms", {
    headers,
    multipart: { topic: "Mechanics", solo: "1" },
  });
  const { code } = await created.json();
  expect(
    await (await call(page, "rooms/" + code + "/activity")).json(),
  ).toEqual([]);
  await page.route("**/rooms/*/activity", (route) =>
    route.fulfill({
      json: [
        {
          stage: "verify",
          model: "deepseek-ai/DeepSeek-V4.1-Flash-1017-fast",
          ms: 1234,
          input: 587,
          thinking: null,
          output: null,
          at: Date.now(),
        },
      ],
    }),
  );
  await page.evaluate(() => localStorage.setItem("colaminar.locale.v1", "de"));
  await page.goto("/rooms/" + code);
  const trigger = button(page, "KI-Aktivität");
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "KI-Aktivität" });
  await expect(panel).toContainText("Nebius Token Factory");
  await expect(panel).toContainText("Antwortprüfung");
  await expect(panel).toContainText(
    "deepseek-ai/DeepSeek-V4.1-Flash-1017-fast",
  );
  await expect(panel.locator(".usage-total")).toContainText("587");
  await expect(panel).toContainText("Einige Tokenzahlen fehlen");
  await expect(
    panel.getByRole("link", { name: "Gesamte KI-Nutzung" }),
  ).toHaveAttribute("href", "/usage");
  await expect(panel).toContainText("1.234 ms");
  await expect(panel).toContainText("Eingabetokens 587");
  await expect(panel).toContainText("Ausgabetokens —");
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("AI usage page totals session tokens and shows models and tasks", async ({
  page,
}) => {
  await page.goto("/");
  expect((await call(page, "usage")).status()).toBe(401);
  await page.getByRole("link", { name: "View AI usage" }).click();
  await expect(page.getByText("No AI responses recorded yet.")).toBeVisible();
  expect((await call(page, "usage/site")).ok()).toBeTruthy();
  await call(page, "auth", { action: "guest", name: "Guest" });
  await page.goto("/usage");
  await expect(page.getByText("No AI responses recorded yet.")).toBeVisible();
  const total = {
    requests: 3,
    input: 1123,
    output: 523,
    tokens: 1646,
    thinking: 97,
    thinkingReports: 2,
    partial: false,
  };
  await page.route("**/api/usage", (route) =>
    route.fulfill({
      json: {
        total,
        sessions: 2,
        models: [{ model: "Qwen/Qwen3-30B-A3B-Instruct-2507", usage: total }],
        tasks: [{ stage: "plan", requests: 3 }],
      },
    }),
  );
  await button(page, "My sessions").click();
  await expect(page.locator(".usage-total strong")).toHaveText("1,646");
  await expect(page.locator(".usage-stats dd")).toHaveText([
    "1,123",
    "523",
    "97",
    "3",
    "2",
  ]);
  await expect(
    page.getByText(/Thinking counts available for 2 of 3/),
  ).toBeVisible();
  await expect(page.getByText("Session planning")).toBeVisible();
  await expect(
    page.getByText("Qwen/Qwen3-30B-A3B-Instruct-2507"),
  ).toBeVisible();
  await page.route("**/api/usage/site", (route) =>
    route.fulfill({
      json: {
        total,
        sessions: 2,
        models: [{ model: "Example model", usage: total, cached: 200 }],
        tasks: [{ stage: "plan", requests: 3 }],
        billingThrough: "2026-12-18T20:11:00Z",
        cached: 200,
      },
    }),
  );
  await button(page, "Entire project").click();
  await expect(page.locator(".usage-total strong")).toHaveText("1,646");
  await expect(page.locator(".usage-total")).toContainText("Project tokens");
  const model = page.locator(".usage-row").filter({ hasText: "Example model" });
  await expect(model).toContainText("Cached input 200");
  await expect(model).toContainText("1,646");
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
