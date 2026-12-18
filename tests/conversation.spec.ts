import { test, expect } from "@playwright/test";

test("notebook keeps replies, rich math, reading position and mobile focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/rooms/new");
  await page.getByLabel("Display name").fill("Maya");
  await page.getByLabel(/16 or older/).check();
  await page.getByLabel(/What do you/).fill("Orbital mechanics");
  await button("Create room").click();
  const grip = page.getByRole("separator", { name: "Resize conversation" });
  await expect(grip).toBeVisible();
  const width = await page
    .locator("aside.chat")
    .evaluate((el) => el.clientWidth);
  await grip.press("ArrowLeft");
  await expect
    .poll(() => page.locator("aside.chat").evaluate((el) => el.clientWidth))
    .toBe(width + 24);
  const input = page.getByLabel("Message", { exact: true });
  await input.fill("**Potential**\n\n$$V(r)=-\\frac{GM}{r}$$");
  await button("Send message").click();
  await expect(page.locator(".chat-entry strong").last()).toHaveText(
    "Potential",
  );
  await button("Copy LaTeX").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    "V(r)=-\\frac{GM}{r}",
  );
  await button("Reply to Maya").click();
  await input.fill("Why the minus sign?");
  await input.press("Enter");
  await expect(page.locator(".quoted")).toContainText("Maya");
  await page.reload();
  await expect(page.locator(".quoted")).toContainText("Potential");
  await expect
    .poll(() => page.locator("aside.chat").evaluate((el) => el.clientWidth))
    .toBe(width + 24);
  await input.fill("My unsent draft");
  await button("Expand conversation").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(input).toHaveValue("My unsent draft");
  await page.keyboard.press("Escape");
  await expect(button("Expand conversation")).toBeFocused();
  const path = page.url().split("/").at(-1);
  const post = async (text: string) => {
    const result = await page.request.post("/api/rooms/" + path + "/chat", {
      headers: { "X-Colaminar": "1" },
      data: { text },
    });
    expect(result.ok()).toBe(true);
  };
  await post("Long note\n\n" + "Line of reasoning.\n".repeat(42));
  const log = page.getByRole("log");
  await expect(log.getByText(/Long note/)).toBeVisible();
  await log.evaluate((el) => (el.scrollTop = 0));
  await expect(button("Latest")).toBeVisible();
  await post("Check units");
  await expect(button("1 new")).toBeVisible();
  expect(await log.evaluate((el) => el.scrollTop)).toBeLessThan(12);
  await button("1 new").click();
  await expect(log.getByText("Check units")).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Conversation").click();
  await expect(input).toHaveValue("My unsent draft");
  const pull = page.locator(".pull-sheet");
  await expect(pull).toBeVisible();
  await page.getByRole("dialog").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const box = (await pull.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 260, { steps: 5 });
  await page.mouse.up();
  await expect(button("Conversation")).toBeFocused();
});

test("streamed hints typeset once complete and stay still when idle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let streaming = true;
  await page.route("**/rooms/*/view", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.messages.push({
      id: "simulated",
      created: new Date().toISOString(),
      kind: "ai",
      author: null,
      replyTo: null,
      streaming,
      text:
        "**Energy**\n\n$$E_k=\\frac{1}{2}" +
        (streaming
          ? ""
          : "mv^2$$\n\n- *Check* units.\n- Compare $m$ and $2m$."),
    });
    await route.fulfill({ response, json });
  });
  await page.goto("/rooms/new");
  await page.getByLabel("Display name").fill("Alex");
  await page.getByLabel(/16 or older/).check();
  await page.getByLabel(/What do you/).fill("Kinetic energy");
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await page.getByRole("button", { name: "Conversation", exact: true }).click();
  const hint = page.locator('.chat-entry[data-ai="true"]');
  await expect(hint.locator(".rich-text strong")).toHaveText("Energy");
  await expect(hint).not.toContainText("frac");
  const animations = () =>
    page
      .locator(".chat")
      .evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running").length,
      );
  await expect.poll(animations).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(animations).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  streaming = false;
  await expect(hint.locator(".katex")).toHaveCount(3);
  await expect(hint.locator("em")).toHaveText("Check");
  await expect.poll(animations).toBe(0);
  expect(
    await page
      .getByRole("log")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
