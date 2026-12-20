import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { messages } from "../src/lib/i18n";

const m = messages.en;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function checkLayout(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const width = page.viewportSize()!.width;
  const overflow = await page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll("main, header, footer"),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.tagName, el.className, el.scrollWidth, el.clientWidth]),
  );
  expect(overflow, `${page.url()} at ${width}px`).toEqual([]);
}

async function checkAccessibility(page: Page) {
  await checkLayout(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)]),
    page.url(),
  ).toEqual([]);
}

test("loading, startup failure and a successful retry preserve the join path", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const gate = Promise.withResolvers<void>();
  await page.route(
    "**/api/me",
    async (route) => {
      await gate.promise;
      await route.fulfill({
        status: 503,
        json: { error: "Temporarily offline" },
      });
    },
    { times: 1 },
  );
  await page.goto("/");
  await expect(
    page.getByRole("status").filter({ hasText: m.nav.openingSpace }),
  ).toBeVisible();
  gate.resolve();
  await expect(
    page.getByRole("alert").filter({ hasText: "Temporarily offline" }),
  ).toBeVisible();
  await button(page, m.nav.retry).click();
  const code = page.getByRole("textbox", { name: m.home.roomCode });
  await expect(code).toBeVisible();
  await checkAccessibility(page);

  for (const [value, message] of [
    ["A1", m.home.errLength],
    ["ab-c12", m.home.errChars],
  ]) {
    await code.fill(value);
    await code.press("Enter");
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(code).toHaveAccessibleDescription(message);
  }
  await code.fill("abc 123");
  await expect(code).toHaveValue("ABC123");
  await expect(code).not.toHaveAttribute("aria-invalid", "true");
  await code.press("Enter");
  await expect(page).toHaveURL("/rooms/ABC123");
  await expect(page.getByLabel(m.create.displayName)).toBeVisible();
  await checkLayout(page);
});

test("the mobile menu opens by keyboard, returns focus and reaches sign-up", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/rooms/new");
  const menu = button(page, m.nav.menuToggle);
  const signIn = page.getByRole("link", { name: m.nav.signIn });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(signIn).toBeFocused();
  await expect(signIn).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(signIn).toBeHidden();
  await menu.press("Space");
  await signIn.press("Enter");
  await expect(page).toHaveURL("/auth");
  await button(page, m.auth.signUp).click();
  await expect(page.getByLabel(m.auth.displayName)).toBeVisible();
  await checkAccessibility(page);
});

test("German solo setup and expanded materials fit desktop, tablet and phone", async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: "de-AT",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const de = messages.de.create;
  await page.goto("/");
  await page.getByRole("link", { name: de.titleSolo }).click();
  await expect(page).toHaveURL("/rooms/new?solo=1");
  await expect(button(page, de.individual)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByText(de.addMaterials).click();
  await page
    .getByLabel(de.notesLabel)
    .fill("Energieerhaltung bei einem elastischen Stoß");
  for (const width of [1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await checkLayout(page);
    await button(page, de.submitSolo).click({ trial: true });
  }
  await checkAccessibility(page);
  await context.close();
});

test("a new account can reach Progress, save a profile and dismiss deletion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const signup = await page.request.post("/api/auth", {
    headers: { "X-Colaminar": "1" },
    data: {
      action: "signup",
      name: "Ines",
      email: `profile-${Date.now()}@example.org`,
      password: "only-for-local-testing",
    },
  });
  expect(signup.ok()).toBe(true);
  await page.goto("/memory");
  await expect(page.getByText(m.memory.empty)).toBeVisible();
  await page.getByRole("link", { name: m.nav.progress }).click();
  await expect(page.getByText(m.progress.empty)).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole("link", { name: m.nav.settings }).click();
  const university = page.getByLabel(m.settings.university);
  await university.fill("Universität Wien");
  await page.getByRole("switch", { name: m.settings.reduceMotion }).click();
  await button(page, m.settings.saveSettings).click();
  await expect(page.getByText(m.settings.saved)).toBeVisible();
  await page.reload();
  await expect(university).toHaveValue("Universität Wien");
  await expect(
    page.getByRole("switch", { name: m.settings.reduceMotion }),
  ).toBeChecked();
  await page.setViewportSize({ width: 768, height: 1024 });
  await checkAccessibility(page);
  const remove = button(page, m.settings.deleteAccount);
  await remove.click();
  const dialog = page.getByRole("dialog", { name: m.settings.deleteTitle });
  await dialog.getByRole("button", { name: m.settings.cancel }).click();
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();
  await expect(university).toHaveValue("Universität Wien");
});

test("the mobile home menu stays anchored and changing language keeps the current session", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/config" || path === "/api/me") requests.push(path);
  });
  await page.goto("/");
  await page.getByLabel(m.home.roomCode).fill("xyz");
  const menu = button(page, m.nav.menuToggle);
  const closed = await menu.boundingBox();
  await menu.click();
  expect(await menu.boundingBox()).toEqual(closed);
  await page.locator(".cl-lang-trigger").click();
  await button(page, "Deutsch").click();
  await expect(page.getByLabel(messages.de.home.roomCode)).toHaveValue("XYZ");
  await checkAccessibility(page);
  expect(requests).toEqual(["/api/config", "/api/me"]);
});

test("room creation and AI usage stay in the hero above the real, provider-free tour", async ({
  page,
}) => {
  const inference: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/demo")) inference.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Orbit");
  const hero = page.getByRole("region", { name: m.home.consoleLabel });
  const usage = hero.getByRole("link", { name: m.activity.view });
  const create = hero.getByRole("link", { name: m.home.createRoom });
  await expect(usage).toHaveAttribute("href", "/usage");
  await expect(create).toHaveAttribute("href", "/rooms/new");
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
    [320, 667],
  ]) {
    await page.setViewportSize({ width, height });
    await checkLayout(page);
    for (const link of [usage, create])
      await expect(link).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: m.home.tour }).click();
  const tour = page.locator("#study-tour");
  await expect(tour).toBeInViewport();
  for (const [index, file] of ["predict", "discuss", "memory"].entries()) {
    const select = tour.locator(".tour-steps button").nth(index);
    await select.press("Enter");
    await expect(select).toHaveAttribute("aria-pressed", "true");
    const preview = tour.getByRole("button", { name: "View full screenshot" });
    await preview.press("Enter");
    const dialog = page.getByRole("dialog");
    const image = dialog.getByRole("img");
    await expect(image).toHaveAttribute("src", "/tour/" + file + ".webp");
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(1440);
    await button(page, "Actual size").click();
    await expect(image).toHaveCSS("width", "1440px");
    await page.keyboard.press("Escape");
    await expect(preview).toBeFocused();
  }
  await checkAccessibility(page);
  expect(inference).toEqual([]);
});

test("scrolling moves through the tour in either direction without changing a join code", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const input = page.getByLabel(m.home.roomCode);
  await input.fill("sci123");
  const tour = page.locator("#study-tour");
  for (const step of [0, 1, 2, 1, 0]) {
    await tour.evaluate((section, step) => {
      const pin = section.querySelector<HTMLElement>(".tour-pin")!;
      const distance =
        section.getBoundingClientRect().height - pin.offsetHeight;
      window.scrollTo(
        0,
        scrollY + section.getBoundingClientRect().top + (step / 2) * distance,
      );
    }, step);
    await expect(tour.locator(".tour-steps button").nth(step)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  await expect(input).toHaveValue("SCI123");
});

test("the live room settings on home carry into topic and material setup", async ({
  page,
}) => {
  for (const materials of [false, true]) {
    await page.setViewportSize(
      materials ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    );
    await page.goto("/");
    const plan = page.locator("#room-plan");
    await plan.getByRole("button", { name: m.create.individual }).click();
    await plan.getByRole("button", { name: m.modes.Exam }).click();
    await plan.getByLabel(m.agenda.problemFormat).selectOption("Short answer");
    await plan.getByLabel(m.create.problemCount).fill("5");
    await page.getByLabel(m.home.roomCode).fill("abc123");
    await button(
      page,
      materials ? m.create.addMaterials : "Choose a topic",
    ).click();
    await expect(page).toHaveURL(/\/rooms\/new\?/);
    expect(page.url()).not.toContain("ABC123");
    await expect(
      page.getByRole("heading", { name: m.create.titleSolo }),
    ).toBeVisible();
    await expect(button(page, m.modes.Exam)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByLabel(m.agenda.problemFormat)).toHaveValue(
      "Short answer",
    );
    await expect(page.getByLabel(m.create.problemCount)).toHaveValue("5");
    const picker = page.locator(".materials-picker");
    await expect(picker).toHaveJSProperty("open", materials);
    if (materials) await picker.locator("summary").click();
    await button(page, m.create.group).click();
    await expect(picker).toHaveJSProperty("open", false);
    await expect(
      page.getByRole("heading", { name: m.create.titleGroup }),
    ).toBeVisible();
  }
  await page.goto(
    "/rooms/new?mode=constructor&format=bad&solo=2&problemCount=999",
  );
  await expect(button(page, m.modes.Learn)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button(page, m.create.group)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel(m.agenda.problemFormat)).toHaveValue("Auto");
  await expect(page.getByLabel(m.create.problemCount)).toHaveValue("3");
});

test("the conversation capture can be inspected by keyboard with WebGL unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(native, {
      apply(fn, canvas, args) {
        return args[0] === "webgl2" ? null : Reflect.apply(fn, canvas, args);
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator(".orbit-mark canvas")).toHaveAttribute(
    "data-fallback",
    "",
  );
  await expect(page.locator(".orbit-plane").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  const view = page.locator(".home-chat .feature-copy button");
  await view.press("Enter");
  const dialog = page.getByRole("dialog", { name: m.chat.title });
  await expect(dialog.getByRole("img")).toHaveAttribute(
    "src",
    "/tour/notebook.webp",
  );
  await checkAccessibility(page);
  await page.keyboard.press("Escape");
  await expect(view).toBeFocused();
  await checkAccessibility(page);
});
