// The portrait in words, in React and Astro: its picture at rest until it draws, where it listens for the pointer, the
// theme, two on one page, and what is left of one when it goes. What it draws over time is the engine's own test
// (packages/portrait/test/browser/motion.spec.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { portraitDrawn } from "./helpers.js";

const pages = [
  ["React", "http://localhost:4402/?probe=portraits"],
  ["Astro", "http://localhost:4403/portraits/"],
] as const;

const one = (page: Page) => page.locator("[data-one]");
const two = (page: Page) => page.locator("[data-two]");
const pixels = (figure: Locator) => figure.locator("canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL());

/** How many of the portrait's pixels have a colour: at rest it has none. */
const coloured = (figure: Locator) =>
  figure.locator("canvas").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 20) n++;
    return n;
  });

/** Counts what is drawn on the page's canvases, and on canvases no longer on the page. */
async function counting(page: Page) {
  await page.addInitScript(() => {
    const draws = { all: 0, gone: 0 };
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (...a) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.dataset.part === "word-portrait-canvas") {
        draws.all++;
        if (!this.canvas.isConnected) draws.gone++;
      }
      return fill.apply(this, a);
    };
    Object.assign(window, { draws });
  });
}
const draws = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { draws: { all: number; gone: number } }).draws }));
const theme = (page: Page, to: string) => page.evaluate((to) => void (document.documentElement.dataset.theme = to), to);
const moment = (page: Page) => page.waitForTimeout(250);

for (const [framework, url] of pages) {
  test.describe(framework, () => {
    test("its picture at rest stands in until it draws, in the room it will fill", async ({ page }) => {
      // Time stands still, so nothing starts until the test lets it.
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(1000);
      await page.goto(url);
      const still = one(page).locator('[data-part="word-portrait-still"]');
      await expect(still).toBeVisible();
      // The canvas has the name: the picture is never read beside it, whatever its alt says.
      await expect(still).toHaveAttribute("aria-hidden", "true");
      await expect(one(page)).not.toHaveAttribute("data-drawn");
      const room = await one(page).boundingBox();
      const picture = await still.locator("img").boundingBox();
      expect(picture).toEqual(room);
      // Time goes on until it has drawn: React may start it a moment after its picture shows.
      await expect
        .poll(async () => {
          await page.clock.runFor(500);
          return one(page).getAttribute("data-drawn");
        })
        .toBe("");
      await portraitDrawn(one(page).locator(".."));
      await expect(still).toBeHidden();
      expect(await one(page).boundingBox()).toEqual(room);
      const canvas = await one(page).locator("canvas").boundingBox();
      expect(Math.abs(canvas!.height - room!.height), "the canvas fills the room kept for it").toBeLessThan(1.5);
    });

    test("on a dark page its picture at rest is letters on the page, not a box of its own", async ({ page }) => {
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(1000);
      await page.goto(url);
      await theme(page, "dark");
      await expect(one(page).locator('[data-part="word-portrait-still"] img')).toBeVisible();
      // Moved by its page, the figure is a picture by itself: there is only its own ground behind what is in it.
      await one(page).evaluate((f) => ((f.style.transform = "translateX(1px)"), f.scrollIntoView()));
      // A picture as a page gives it: dark letters on the light page's white.
      await one(page)
        .locator('[data-part="word-portrait-still"] img')
        .evaluate(async (i: HTMLImageElement) => {
          i.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path fill="#fff" d="M0 0h10v10H0z"/><path fill="#222" d="M4 4h2v2H4z"/></svg>')}`;
          await i.decode();
        });
      const shot = (await one(page).screenshot()).toString("base64");
      const [darkest, lightest, paper] = await page.evaluate(async (shot) => {
        const picture = Object.assign(new Image(), { src: `data:image/png;base64,${shot}` });
        await picture.decode();
        const c = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height }).getContext("2d")!;
        c.drawImage(picture, 0, 0);
        const d = c.getImageData(0, 0, picture.width, picture.height).data;
        const greens = Array.from({ length: d.length / 4 }, (_, i) => d[4 * i + 1]);
        const own = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)!.map(Number);
        return [greens.reduce((a, b) => Math.min(a, b)), greens.reduce((a, b) => Math.max(a, b)), own[1]];
      }, shot);
      expect(paper).toBeGreaterThan(8);
      expect(darkest, "no darker than the page").toBeGreaterThanOrEqual(paper - 2);
      expect(lightest, "and its letters show").toBeGreaterThan(paper + 40);
    });

    test("it is a named picture, and a page can add to its figure", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("img", { name: "A gardener, drawn in the words of a garden" })).toBeVisible();
      await expect(one(page)).toHaveJSProperty("tagName", "FIGURE");
      await expect(one(page)).toHaveCSS("width", "440px");
    });

    test("given an empty name, it is still a picture with one", async ({ page }) => {
      await page.goto(framework === "React" ? "http://localhost:4402/?probe=portrait-unnamed" : "http://localhost:4403/portrait-unnamed/");
      await expect(page.locator("canvas")).toHaveAccessibleName("A portrait drawn in words");
    });

    test("on a dark page its letters are the light weight, and on a light one the regular", async ({ page }) => {
      await page.addInitScript(() => {
        const fonts: string[] = [];
        const fill = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (...a) {
          fonts.push(this.font);
          return fill.apply(this, a);
        };
        Object.assign(window, { fonts });
      });
      await page.goto(url);
      const last = () => page.evaluate(() => (window as unknown as { fonts: string[] }).fonts.at(-1) ?? "");
      await expect(two(page)).toHaveAttribute("data-drawn", "");
      expect(await last()).not.toMatch(/^300 /);
      await theme(page, "dark");
      await expect.poll(last).toMatch(/^300 /);
      await theme(page, "light");
      await expect.poll(last).not.toMatch(/^300 /);
    });

    test("a word that is markup is drawn, never read as markup", async ({ page }) => {
      await page.addInitScript(() => {
        const letters = new Set<string>();
        const fill = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (...a) {
          letters.add(a[0]);
          return fill.apply(this, a);
        };
        Object.assign(window, { letters });
      });
      await page.goto(url);
      await expect(two(page)).toHaveAttribute("data-drawn", "");
      expect(await page.evaluate(() => ["<", "/", ">"].every((c) => (window as unknown as { letters: Set<string> }).letters.has(c)))).toBe(true);
      await expect(page.locator("[data-loose]")).toHaveCount(0);
    });

    test("it turns dark with the page, and back", async ({ page }) => {
      await page.goto(url);
      await expect(one(page)).toHaveAttribute("data-drawn", "");
      await moment(page);
      const light = await pixels(one(page));
      await theme(page, "dark");
      await expect.poll(() => pixels(one(page))).not.toBe(light);
      const paper = await one(page).locator("canvas").evaluate((c: HTMLCanvasElement) => [...c.getContext("2d")!.getImageData(1, 1, 1, 1).data]);
      expect(paper.slice(0, 3)).toEqual([24, 24, 24]);
      await theme(page, "light");
      await expect.poll(() => pixels(one(page))).toBe(light);
    });

    test("it listens from the element it is within, through what lies over it, and the other portrait keeps still", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(url);
      await expect(one(page)).toHaveAttribute("data-drawn", "");
      await expect(two(page)).toHaveAttribute("data-drawn", "");
      expect(await coloured(one(page))).toBeLessThan(10);
      await page.mouse.move(230, 200);
      await expect.poll(() => coloured(one(page))).toBeGreaterThan(100);
      expect(await coloured(two(page))).toBeLessThan(10);
    });
  });
}

test("React: the page drawn again doesn't start it again, and one taken away draws no more", async ({ page }) => {
  await counting(page);
  await page.goto(pages[0][1]);
  await expect(one(page)).toHaveAttribute("data-drawn", "");
  await expect(two(page)).toHaveAttribute("data-drawn", "");
  await moment(page);
  const before = await draws(page);
  expect(before.all).toBeGreaterThan(0);
  const again = page.getByRole("button", { name: "Again" });
  for (let i = 0; i < 4; i++) await again.click();
  await moment(page);
  expect(await draws(page)).toEqual(before);
  await again.click();
  await expect(two(page)).toHaveCount(0);
  await theme(page, "dark");
  await moment(page);
  const after = await draws(page);
  expect(after.all).toBeGreaterThan(before.all);
  expect(after.gone).toBe(0);
});

test("React: a new light or turn is taken by the portrait that is there, at once, without its opening again", async ({ page }) => {
  await counting(page);
  await page.goto(pages[0][1]);
  await expect(one(page)).toHaveAttribute("data-drawn", "");
  await expect(two(page)).toHaveAttribute("data-drawn", "");
  await moment(page);
  const rest = await pixels(one(page));
  const before = await draws(page);
  const now = await page.evaluate(() => {
    (Array.from(document.querySelectorAll("button")).find((b) => b.textContent === "Fainter") as HTMLElement).click();
    return new Promise<string>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector<HTMLCanvasElement>("[data-one] canvas")!.toDataURL()))));
  });
  expect(now).not.toBe(rest);
  await moment(page);
  expect(await pixels(one(page)), "one frame, and it is that light's").toBe(now);
  expect((await draws(page)).all - before.all).toBe(1);
  // Its own light again, its turn off and what it listens from changed: still the one portrait, as it was.
  await page.getByRole("button", { name: "Still" }).click();
  await moment(page);
  expect(await pixels(one(page))).toBe(rest);
  expect((await draws(page)).all - before.all).toBe(2);
});

test("Astro: a portrait kept between pages plays its opening once, and listens from the element it is within there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await counting(page);
  await page.goto("http://localhost:4403/router/kept-one/");
  const kept = page.locator("[data-kept]");
  await expect(kept).toHaveAttribute("data-drawn", "");
  await kept.evaluate((f) => (f.dataset.same = ""));
  // What it does by itself is over: from here it draws only what it is asked to.
  await page.waitForTimeout(5200);
  const before = await draws(page);
  // Not with the mouse: the head would turn toward it.
  await page.getByRole("link", { name: "On" }).evaluate((a: HTMLElement) => a.click());
  await expect(page).toHaveTitle("Kept, two");
  await expect(kept).toHaveAttribute("data-same", "");
  await page.waitForTimeout(1500);
  expect((await draws(page)).all - before.all).toBeLessThan(10);
  expect(await coloured(kept)).toBeLessThan(10);
  // Over what lies on it: only the element round them both hears the pointer.
  const box = (await page.locator("h1").boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 100);
  await expect.poll(() => coloured(kept)).toBeGreaterThan(50);
});

test("Astro: without JavaScript its picture at rest is what there is", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(pages[1][1]);
  await expect(one(page).locator("img")).toBeVisible();
  await context.close();
});

test("Astro: with its client router, the next page's portrait draws and the last page's stops", async ({ page }) => {
  await counting(page);
  await page.goto("http://localhost:4403/router/one/");
  await expect(page.locator('[data-part="word-portrait"]')).toHaveAttribute("data-drawn", "");
  await page.getByRole("link", { name: "The second page" }).click();
  await expect(page).toHaveTitle(/Page two/);
  await expect(page.locator('[data-part="word-portrait"]')).toHaveAttribute("data-drawn", "");
  await expect(page.locator('[data-part="word-portrait"]')).toHaveCount(1);
  // And back: the first page is swapped in anew, with a portrait of its own.
  await page.goBack();
  await expect(page).toHaveTitle(/Page one/);
  await expect(page.locator('[data-part="word-portrait"]')).toHaveAttribute("data-drawn", "");
  await moment(page);
  const before = await draws(page);
  await theme(page, "dark");
  await expect.poll(async () => (await draws(page)).all).toBeGreaterThan(before.all);
  expect((await draws(page)).gone).toBe(before.gone);
});
