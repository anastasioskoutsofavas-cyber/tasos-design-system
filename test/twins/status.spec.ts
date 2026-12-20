// The status's spinner, in both frameworks: its star turns while it spins, and under reduced motion it holds still,
// the word unswept. With Astro's client router, a spinning status on a page swapped in spins too.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

const glyph = (page: Page) => page.locator("[data-part='status-glyph']");

/**
 * Settles once the star shows a frame other than ✶. A spinning star leaves ✶ within 120 ms of starting; the wait
 * looks at every frame drawn, for a while, so a busy machine that starts the timer late still settles it.
 */
const turns = (page: Page) =>
  page.waitForFunction(
    () => {
      const star = document.querySelector("[data-part='status-glyph']");
      return star !== null && star.textContent !== "✶";
    },
    null,
    { polling: "raf", timeout: 5000 },
  );

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test.describe(`${framework}: a spinning status`, () => {
    test.use({ reducedMotion: "no-preference" });

    test("turns its frames", async ({ page }) => {
      await page.goto(url("status/spin"));
      await turns(page);
    });
  });

  test(`${framework}: under reduced motion the status holds still`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(url("status/spin"));
    await page.waitForTimeout(500);
    await expect(glyph(page)).toHaveText("✶");
    const word = page.locator("[data-part='status-word']");
    expect(await word.evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  });
}

test("Astro: a status swapped in by the client router spins", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("http://localhost:4403/router/one/");
  // The first page draws a still status, so the status's script has run already: only the router's page-load event
  // can attach the spinning one the second page brings.
  await expect(glyph(page)).toHaveText("✶");
  // Settled once the second page has landed; a full load instead would end the wait with an error.
  const landed = page.evaluate(
    () => new Promise((done) => document.addEventListener("astro:page-load", done, { once: true })),
  );
  await page.getByRole("link", { name: "The second page" }).click();
  await landed;
  await expect(page).toHaveTitle(/Page two/);
  await turns(page);
});
