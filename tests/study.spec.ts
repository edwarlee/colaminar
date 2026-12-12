import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const headers = { "X-Colaminar": "1" };
const call = (page: Page, path: string, data = {}) =>
  page.request.post("/api/" + path, { headers, data });

test("PDF, two private students, voice, peer teaching, claim and continue", async ({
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
  await expect(
    host.getByText("One PDF with selectable text, up to 5 MB."),
  ).toBeVisible();
  await host.getByLabel("Display name").fill("Maya");
  await host.getByLabel(/What do you/).fill("Energy");
  await host
    .locator("input[type=file]")
    .setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer });
  await button(host, "Create room").click();
  await expect(host.getByText("PDF included")).toBeVisible({ timeout: 18000 });
  const code = host.url().split("/").at(-1)!;
  const room = "rooms/" + code + "/";
  await student.goto("/");
  await student.getByLabel("Room code").fill(code.toLowerCase());
  await button(student, "Join room").click();
  await student.getByLabel("Display name").fill("Alex");
  await button(student, "Join room").click();
  await expect(student.getByText("Alex (you)")).toBeVisible();
  await expect(host.getByText("Students (2)")).toBeVisible();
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
  await button(host, "Mute microphone").click();
  await button(student, "Leave voice").click();
  await button(host, "Leave voice").click();
  await button(student, "Conversation").click();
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
  await expect(host.getByText(/From your notes: Conservation/)).toBeVisible();
  await button(host, "End session").click();
  await button(host, "End and generate Memory").click();
  await expect(student.getByText("Your progress")).toBeVisible();
  await expect(host.getByText("Your progress")).toBeVisible();
  const id = host.url().split("/").at(-1)!;
  const [record] = await (await call(host, "memory/" + id)).json();
  expect(record.summary.participant_profiles).toHaveLength(1);
  expect(record.summary.concepts_covered[0].group_mastery_score).toBe(0.5);
  expect((await call(student, "memory")).status()).toBe(403);
  await host.getByText("Claim account to save").click();
  await host.getByLabel("Email").fill("test" + Date.now() + "@example.org");
  await host
    .getByLabel("Password", { exact: true })
    .fill("only-for-local-testing");
  await button(host, "Claim account").click();
  await expect(host.getByText("Continue from this Memory")).toBeVisible();
  const download = host.waitForEvent("download");
  await button(host, "Export JSON").click();
  expect((await download).suggestedFilename()).toContain(".json");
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
    const peer = await view();
    expect(peer.spotlight.explainer).toBeNull();
    await call(page, path + "advance", { version: peer.version });
    await call(page, path + "check", {
      version: peer.version + 1,
      check: "Still fuzzy",
      takeaway: "",
    });
    await call(page, path + "advance", { version: peer.version + 1 });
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
