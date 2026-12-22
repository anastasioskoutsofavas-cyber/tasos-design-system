// The status's spinner, in every framework: its star turns while it spins, and under reduced motion it holds still,
// the word unswept. With Astro's client router, a spinning status on a page swapped in spins too.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, compiledPages, reactPage } from "./helpers.js";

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

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const) {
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

test("Astro: a status the Astro script didn't draw keeps its own star", async ({ page }) => {
  // A React status on an Astro page carries the same data-part: only Astro's own markup is the Astro script's to turn.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("http://localhost:4403/router/one/");
  await expect(glyph(page)).toHaveText("✶");
  const changes = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const other = document.createElement("p");
        other.dataset.part = "status";
        other.dataset.spin = "";
        other.innerHTML = '<span data-part="status-glyph">✶</span><span data-part="status-word">Elsewhere…</span>';
        document.body.append(other);
        let seen = 0;
        new MutationObserver((m) => (seen += m.length)).observe(other.firstElementChild!, {
          childList: true,
          characterData: true,
          subtree: true,
        });
        document.dispatchEvent(new Event("astro:page-load"));
        setTimeout(() => done(seen), 600);
      }),
  );
  expect(changes).toBe(0);
});

test("React: a note given as false or null draws no brackets", async ({ page }) => {
  // As `note={busy && "esc to interrupt"}` gives it when there is nothing to say.
  await page.goto("http://localhost:4402/?probe=status-no-note");
  await expect(page.locator("[data-part='status']")).toHaveCount(2);
  await expect(page.locator("[data-part='status-note']")).toHaveCount(0);
});
