import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { links } from "../src/showcase/pages";

test("appearance, glass and accessibility preferences persist", async ({
  page,
}) => {
  await page.goto("/design-system");
  const blur = () =>
    page
      .locator(".ds-sample")
      .evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backdropFilter),
      );
  for (const [i, px] of ["14px", "26px", "10px"].entries())
    expect((await blur())[i]).toContain(px);
  await page.getByRole("button", { name: "Dark" }).click();
  const aurora = page.locator('.cl-menu [data-theme="Aurora"] i');
  const gradient = await aurora.evaluate(
    (el) => getComputedStyle(el).backgroundImage,
  );
  const palette = page.locator(".cl-menu");
  for (const theme of [
    "Abyss",
    "Racing Green",
    "Orbit",
    "Iris",
    "Glacier",
    "Monochrome",
    "Aurora",
    "Dawn",
  ]) {
    await page.locator(".cl-theme").click();
    await expect(palette).toBeVisible();
    await expect(aurora).toHaveCSS("background-image", gradient);
    await palette.getByRole("button", { name: theme, exact: true }).click();
    await expect(palette).toBeHidden();
    await expect(page.locator(".cl-theme")).toHaveText(theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  }
  await page.getByRole("button", { name: "Preferences" }).click();
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await page.getByRole("switch", { name: "Reduce transparency" }).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".cl-theme")).toHaveText("Dawn");
  expect(await blur()).toEqual(["none", "none", "none"]);
  expect(
    await page
      .locator(".ds-sheet")
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe("0s");
});
test("private response, equation rendering and one-click check", async ({
  page,
}) => {
  await page.goto("/design-system#study-tools");
  await expect(page.locator(".katex-html").first()).toContainText("λ");
  const submit = page.getByRole("button", { name: "Submit privately" });
  await expect(submit).toBeDisabled();
  await page.locator("textarea").fill("It points in the opposite direction.");
  await expect(submit).toBeDisabled();
  await page.getByRole("radio", { name: "4" }).check();
  await submit.click();
  await expect(page.getByText("Answer submitted in preview")).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("button", { name: "Got it" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("transcription requires a separate choice and resets on leave", async ({
  page,
}) => {
  await page.goto("/design-system#participants");
  const toggle = page.getByRole("button", { name: /Transcription (on|off)/ });
  await expect(toggle).toBeDisabled();
  await page.getByRole("button", { name: "Join voice" }).click();
  await page.getByRole("button", { name: "Unmute microphone" }).click();
  await expect(toggle).toHaveText("Transcription off");
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveText("Transcription off");
  await toggle.click();
  await page.getByRole("button", { name: "Enable transcription" }).click();
  await expect(toggle).toHaveText("Transcription on");
  await page.getByRole("button", { name: "Leave voice" }).click();
  await expect(toggle).toHaveText("Transcription off");
});
test("all sections fit phones and tablets", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/design-system");
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [title] of links) {
      if (width <= 1000)
        await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("link", { name: title, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        title === "Overview" ? "Design system" : title,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        title,
      ).toBeLessThanOrEqual(width);
    }
  }
  expect(errors).toEqual([]);
});
for (const scheme of ["light", "dark"] as const) {
  test("accessibility smoke test in " + scheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto("/design-system");
    await expect(page.getByRole("button", { name: "System" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const checks = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      checks.violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    ).toEqual([]);
  });
}
test("mobile navigation, material dialog and a mixed color token", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/design-system");
  await page.getByRole("button", { name: /Clear Floating docks/ }).click();
  await expect(page.getByRole("dialog")).toContainText("14px");
  await page.keyboard.press("Escape");
  await page.locator(".cl-theme").click();
  await page.locator(".cl-menu").getByText("Monochrome").click();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Colors", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".ds-token").filter({ hasText: "--panel" }),
  ).toContainText("#F4F5F7");
});

test("headings, logo and body use the intended font treatments", async ({
  page,
}) => {
  await page.goto("/design-system#brand");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brand");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveCSS("font-family", /Newsreader/);
  const logo = page
    .locator(".ds-lockup")
    .getByRole("img", { name: "Colaminar" });
  await expect(logo).toHaveCSS("background-image", /colaminar-light.svg/);
  await expect(page.locator("body")).toHaveCSS(
    "font-family",
    /Instrument Sans/,
  );
  await expect(
    page.getByRole("link", { name: "Logo for light backgrounds" }),
  ).toHaveAttribute("href", "/design/colaminar-light.svg");
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(logo).toHaveCSS("background-image", /colaminar-dark.svg/);
  await expect(
    page.getByRole("link", { name: "Logo for dark backgrounds" }),
  ).toHaveAttribute("href", "/design/colaminar-dark.svg");
});
