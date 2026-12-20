import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const HOME = "/tasos-design-system/";
const paper = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const cssVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test("wears the system's tokens and its font", async ({ page }) => {
  await page.goto(HOME);
  expect(await cssVar(page, "--color-action")).toBe("#1d7374");
  // The font is loaded and drawn, not only named: a face that failed to load would leave the system's fallback mono.
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((f) => f.family.replace(/"/g, "") === "JetBrains Mono" && f.weight === "400" && f.status === "loaded");
  });
  expect(loaded).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?JetBrains Mono"?,/);
});

test("dark from the first paint for a visitor who chose dark", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    // The theme the page has when <body> is first parsed, before anything in it can paint. DOMContentLoaded would be
    // too late: a deferred or module script also runs before it, after the body may have painted light.
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      (window as unknown as { atBody?: string | null }).atBody = document.documentElement.getAttribute("data-theme");
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(HOME);
  expect(await page.evaluate(() => (window as unknown as { atBody?: string | null }).atBody)).toBe("dark");
  expect(await cssVar(page, "--color-paper")).toBe("#181818");
  expect(await paper(page)).toBe("rgb(24, 24, 24)");
});

test("light for a first visit, whatever the system prefers", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(HOME);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
  // The colour the page is painted, not how the stylesheet spells it (the build may shorten #ffffff to #fff).
  expect(await paper(page)).toBe("rgb(255, 255, 255)");
});

test("every request stays under its base path and succeeds", async ({ page, baseURL }) => {
  const bad: string[] = [];
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400 || u.origin !== new URL(baseURL!).origin || !u.pathname.startsWith(HOME)) bad.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(HOME);
  await page.evaluate(() => document.fonts.ready);
  expect(bad).toEqual([]);
});

test("has a title, one h1, a main landmark, and nothing axe can fault", async ({ page }) => {
  await page.goto(HOME);
  await expect(page).toHaveTitle("Tasos — ~/system");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("nothing axe can fault in dark mode either", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(HOME);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the home links both Storybooks, and each draws the glyph", async ({ page }) => {
  await page.goto(HOME);
  for (const name of ["React", "Astro"]) {
    const link = page.getByRole("link", { name: new RegExp(`${name} Storybook`) });
    await expect(link).toHaveAttribute("href", `${HOME}storybook/${name.toLowerCase()}/`);
  }
  for (const framework of ["react", "astro"]) {
    const errors: string[] = [];
    const story = await page.context().newPage();
    story.on("pageerror", (e) => errors.push(e.message));
    story.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await story.goto(`${HOME}storybook/${framework}/iframe.html?id=atoms-glyph--done&viewMode=story`);
    await expect(story.locator("[data-part='glyph']")).toHaveText("✓");
    expect(errors, framework).toEqual([]);
    await story.close();
  }
});

