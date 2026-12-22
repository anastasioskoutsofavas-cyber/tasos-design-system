// The path title follows how far you've read, in every framework: less and how far while you read, (END) at the end,
// and the shell again at the top. A page that fits says the shell; a title that isn't drawn reads nothing until it is.
// With Astro's client router, every page move leaves one reader. A long path gives way; the words after it don't.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, compiledPages, compiledProbe, reactPage } from "./helpers.js";

const reading: Record<string, (page: string) => string> = {
  React: (page: string) => `http://localhost:4402/?probe=reading-${page}`,
  Astro: (page: string) => `http://localhost:4403/reading/${page}/`,
  ...Object.fromEntries(compiledPages.map(([framework]) => [framework, (page: string) => compiledProbe(framework, `reading-${page}`)])),
};
/** Where each framework draws a case. */
const cased = Object.fromEntries([["React", reactPage], ["Astro", astroPage], ...compiledPages]);

const status = (page: Page) => page.locator("[data-part='path-title-status']");
const words = (page: Page) => status(page).evaluate((e) => e.textContent);
const LESS = /^ — less — (\d{1,2}%|\(END\))$/;

/** Scrolls a share of the way through the page: 0 is the top, 1 the end. */
const scrollTo = (page: Page, share: number) =>
  page.evaluate((x) => window.scrollTo(0, (document.documentElement.scrollHeight - window.innerHeight) * x), share);
/** Two frames: time enough for a read asked for on a scroll to come. */
const frames = (page: Page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Counts the scroll listeners on the window, from before the page's own scripts run. */
function countScrolls() {
  const live = new Set<unknown>();
  Object.assign(window, { scrolls: live });
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, fn: unknown, options?: unknown) {
    if (this === window && type === "scroll") live.add(fn);
    return add.call(this, type, fn as EventListener, options as AddEventListenerOptions);
  };
  EventTarget.prototype.removeEventListener = function (this: EventTarget, type: string, fn: unknown, options?: unknown) {
    if (this === window && type === "scroll") live.delete(fn);
    return remove.call(this, type, fn as EventListener, options as EventListenerOptions);
  };
}
/** Keeps the errors the page reports on the window: a ResizeObserver that loops, say. */
function keepErrors() {
  const errors: string[] = [];
  Object.assign(window, { errors });
  window.addEventListener("error", (e) => errors.push(e.message));
}
const errors = (page: Page) => page.evaluate(() => (window as unknown as { errors: string[] }).errors);

const scrollListeners = (page: Page) => page.evaluate(() => (window as unknown as { scrolls: Set<unknown> }).scrolls.size);

for (const [framework, url] of Object.entries(reading)) {
  test(`${framework}: while you read, the title says less and how far, then (END), and zsh again at the top`, async ({ page }) => {
    await page.addInitScript(keepErrors);
    await page.goto(url("tall"));
    await expect(status(page)).toBeAttached();
    expect(await words(page)).toBe(" — zsh");
    await scrollTo(page, 1 / 3);
    await expect.poll(() => words(page)).toMatch(LESS);
    expect(await words(page)).not.toContain("(END)");
    await scrollTo(page, 1);
    await expect.poll(() => words(page)).toBe(" — less — (END)");
    await scrollTo(page, 0);
    await expect.poll(() => words(page)).toBe(" — zsh");
    // Reading never sends the browser's size watching round in a loop it can't finish in a frame.
    expect(await errors(page)).toEqual([]);
  });

  test(`${framework}: a page that fits says zsh`, async ({ page }) => {
    await page.goto(url("short"));
    await expect(status(page)).toBeAttached();
    await page.mouse.move(100, 50);
    await page.mouse.wheel(0, 400);
    await frames(page);
    expect(await words(page)).toBe(" — zsh");
  });

  test(`${framework}: a title that isn't drawn reads nothing`, async ({ page }) => {
    await page.addInitScript(countScrolls);
    await page.goto(url("hidden"));
    await expect(status(page)).toBeAttached();
    await frames(page);
    expect(await scrollListeners(page)).toBe(0);
    await scrollTo(page, 1 / 2);
    await frames(page);
    expect(await words(page)).toBe(" — zsh");
    expect(await scrollListeners(page)).toBe(0);
    // Shown again, it says how far you've read now.
    await page.locator("[data-holder]").evaluate((e: HTMLElement) => (e.style.display = ""));
    await expect.poll(() => words(page)).toMatch(LESS);
    expect(await scrollListeners(page)).toBe(1);
  });

  test(`${framework}: a long path gives way and the words after it stay whole`, async ({ page }) => {
    await page.goto(cased[framework]("path-title/long"));
    const path = page.locator("[data-part='path-title-path']");
    expect(await path.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    expect(await status(page).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await words(page)).toBe(" — zsh");
  });
}

test("Astro: page moves leave one reader", async ({ page }) => {
  await page.addInitScript(countScrolls);
  await page.goto("http://localhost:4403/reading/one/");
  await expect(status(page)).toBeAttached();
  await expect.poll(() => scrollListeners(page)).toBe(1);
  for (const title of [/page two/, /page one/, /page two/]) {
    // Settled once the next page has landed; a full load instead would end the wait with an error.
    const landed = page.evaluate(
      () => new Promise((done) => document.addEventListener("astro:page-load", done, { once: true })),
    );
    await page.getByRole("link", { name: "The next page" }).click();
    await landed;
    await expect(page).toHaveTitle(title);
  }
  // The title the last page brought is measured on the next frame, and read from then on.
  await expect.poll(() => scrollListeners(page)).toBe(1);
  await scrollTo(page, 1 / 3);
  await expect.poll(() => words(page)).toMatch(LESS);
});
