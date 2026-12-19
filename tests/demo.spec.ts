import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { en } from "../src/product/demo/en";
import { messages } from "../src/lib/i18n";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const stage = (page: Page) => page.locator(".demo-stage");
const options = (page: Page) => page.locator(".answers input");
const ratings = (page: Page) => page.locator(".cl-confidence input");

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

test("a visitor can teach, verify, and review a private Memory offline", async ({
  page,
  context,
  baseURL,
}) => {
  const unexpected: string[] = [];
  page.on("pageerror", (error) => unexpected.push(error.message));
  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());
    if (
      request.method() !== "GET" ||
      origin !== baseURL ||
      !(
        pathname === "/demo" ||
        pathname.startsWith("/_next/static/") ||
        pathname.startsWith("/design/")
      )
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
  await expect(page.getByText(en.notice)).toBeVisible();
  await expect(page.locator(".demo-group .person")).toHaveCount(3);
  await expect(page.locator(".demo-notes")).toContainText(en.welcome);
  await accessible(page);
  await context.setOffline(true);
  const submit = button(page, "Submit privately");
  await expect(submit).toBeDisabled();
  await options(page).first().focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(options(page).last()).toBeChecked();
  await expect(submit).toBeDisabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowLeft");
  await expect(ratings(page).last()).toBeChecked();
  await expect(page.locator(".demo-count")).toContainText("2/3 submitted");
  await expect(page.locator(".demo-side")).not.toContainText(en.first.equal);
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Your turn to explain" }),
  ).toBeFocused();
  await expect(page.locator(".demo-coach")).toContainText(en.coach.teach.high);
  await expect(page.getByRole("log")).toContainText(en.opening.teach);
  await page.keyboard.press("Tab");
  await expect(button(page, en.replies.teach.force)).toBeFocused();
  await page.keyboard.press("Enter");
  const chat = page.getByRole("log");
  await expect(chat).toContainText(en.typing("Maya"));
  await expect(chat).toContainText(en.answer.force);
  await expect(chat).toContainText(en.followUp);
  await expect(chat).toContainText(en.resolution);
  await expect(chat).not.toContainText(en.diagnosis.equal);
  await page.keyboard.press("Tab");
  await expect(button(page, en.test)).toBeFocused();
  await page.keyboard.press("Enter");
  // The next action is hidden from the accessibility tree during the drop.
  await expect(stage(page).locator(".demo-action button")).toBeDisabled();
  await expect(page.getByRole("heading", { name: en.landed })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(button(page, en.replayMotion)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(button(page, en.check)).toBeDisabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowDown");
  await expect(options(page).nth(1)).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(stage(page)).toContainText(en.connection);
  await expect(button(page, en.seeMemory)).toBeEnabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(button(page, en.seeMemory)).toBeFocused();
  await page.keyboard.press("Enter");
  const memory = page.locator(".demo-memory");
  await expect(memory.locator(".verdict")).toHaveText(["Correct", "Correct"]);
  for (const line of [
    en.first.equal,
    en.confidence(5),
    en.second.equal,
    en.replies.teach.force,
    en.strength.both,
    en.next.both,
  ]) {
    await expect(memory).toContainText(line);
  }
  await expect(page.locator("[data-media-requested]")).toHaveCount(0);
  expect(
    await page.evaluate(() => [sessionStorage.length, localStorage.length]),
  ).toEqual([0, 0]);
  expect(await context.cookies()).toEqual([]);
  expect(unexpected).toEqual([]);
  await context.setOffline(false);
  await page.getByRole("link", { name: en.create }).click();
  await expect(page).toHaveURL(/\/rooms\/new\?demo=free-fall$/);
  const topic = page.getByLabel(messages.en.create.topicLabel);
  await expect(topic).toHaveValue(messages.en.home.demoTopic);
  await topic.fill("Another topic");
  await expect(topic).toHaveValue("Another topic");
  await expect(page.getByLabel(/16 or older/)).not.toBeChecked();
});

test("mobile with reduced motion can question a peer, miss the transfer and join from home", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("link", { name: "Try demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(button(page, "Submit privately")).toBeInViewport();
  await fits(page);
  await options(page).first().check();
  await ratings(page).first().check();
  await button(page, "Submit privately").dblclick();
  await expect(page.locator(".demo-coach")).toContainText(en.diagnosis.heavy);
  await expect(page.locator(".demo-coach")).toContainText(en.coach.ask.low);
  await expect(
    page.getByRole("heading", { name: "Maya’s turn" }),
  ).toBeVisible();
  await button(page, en.replies.ask.bundle).dblclick();
  await expect(page.getByRole("log")).toContainText(en.answer.bundle);
  await expect(page.getByRole("log").locator(".demo-line")).toHaveCount(5);
  await expect(button(page, en.test)).toBeInViewport();
  await fits(page);
  await button(page, en.test).click();
  await expect(stage(page).locator(".demo-ball").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(button(page, en.replayMotion)).toHaveCount(0);
  await button(page, en.nextQuestion).click();
  await options(page).first().check();
  await button(page, en.check).click();
  await expect(stage(page)).toContainText(en.review.light);
  await button(page, en.seeMemory).click();
  await expect(page.locator(".verdict")).toHaveText(["Incorrect", "Incorrect"]);
  await expect(page.locator(".demo-memory")).toContainText(en.strength.bundle);
  await expect(page.locator(".demo-memory")).toContainText(en.next.neither);
  await accessible(page);
  await fits(page);
  await page.getByRole("link", { name: en.join }).click();
  await expect(page.getByLabel("Room code")).toBeFocused();
});

test("a refresh, restart during typing and exit cancel progress, language changes retain choices", async ({
  page,
}) => {
  await page.goto("/demo");
  await options(page).nth(1).check();
  await ratings(page).nth(2).check();
  await page.locator(".cl-lang-trigger").click();
  await button(page, "Deutsch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(options(page).nth(1)).toBeChecked();
  await expect(ratings(page).nth(2)).toBeChecked();
  await page.setViewportSize({ width: 320, height: 700 });
  await fits(page);
  await page.reload();
  await expect(button(page, messages.de.stage.submitPrivately)).toBeDisabled();
  await expect(page.locator("input:checked")).toHaveCount(0);
  await page.locator(".demo-toggle").click();
  await page.locator(".cl-lang-trigger").click();
  await button(page, "中文 (普通话)").click();
  await expect(button(page, messages.zh.stage.submitPrivately)).toBeVisible();
  await fits(page);
  await page.locator(".cl-lang-trigger").click();
  await button(page, "English").click();
  await page.locator(".demo-toggle").click();
  await options(page).nth(1).check();
  await ratings(page).nth(2).check();
  await button(page, "Submit privately").click();
  await expect(page.locator(".demo-coach")).toContainText(en.diagnosis.light);
  await button(page, en.replies.ask.force).click();
  await expect(page.getByRole("log")).toContainText(en.typing("Maya"));
  await button(page, en.restart).click();
  await expect(page.locator("input:checked")).toHaveCount(0);
  await expect(page.locator(".demo-count")).toContainText("0/3 submitted");
  await expect(page.locator(".demo-count")).toContainText("2/3 submitted");
  await expect(page.getByRole("log")).toHaveCount(0);
  await options(page).first().check();
  await ratings(page).last().check();
  await button(page, "Submit privately").click();
  await page.getByRole("link", { name: en.exit }).click();
  await expect(page.getByRole("link", { name: "Try demo" })).toBeVisible();
  await expect(page.locator(".demo")).toHaveCount(0);
});
