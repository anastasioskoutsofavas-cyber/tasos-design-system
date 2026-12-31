// What the portrait does over time. The page's clock is the test's: it moves only when the test moves it.
import { expect, test, type Page } from "@playwright/test";
import { bustShape } from "../fixtures/bust.js";

const PAGE = "/test/browser/pages/motion.html";
const pixels = (page: Page) => page.evaluate(() => window.pixels());
const fills = (page: Page) => page.evaluate(() => window.fills());

/** The page with its clock held, until the portrait has drawn its first frame. */
async function open(page: Page, query = "") {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(PAGE + query);
  await page.locator("body[data-ready]").waitFor({ state: "attached" });
  await page.clock.runFor(2000);
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
}

/** Frames that come late one after another, as on a slow computer. */
async function late(page: Page) {
  for (let k = 0; k < 4; k++) await page.clock.fastForward(60);
}

/** How much of the picture each of the screen's next frames drew, for those that drew any. */
async function parts(page: Page, frames: number): Promise<number[]> {
  await page.evaluate(() => window.drawnArea());
  const parts: number[] = [];
  for (let k = 0; k < frames; k++) {
    await page.clock.runFor(16);
    const part = await page.evaluate(() => window.drawnArea());
    if (part) parts.push(part);
  }
  return parts;
}
/** The pixels of the picture that nothing was drawn on. */
const holes = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    let holes = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) holes++;
    return holes;
  });
const mean = (all: number[]) => all.reduce((sum, part) => sum + part, 0) / all.length;

// The canvas's ink in half cells across and cells down: the face's shape, without its letters.
/**
 * How far this picture is from another, at the pixel that differs most: 0 to 255. Chromium draws the same letters to the
 * same pixels each time. WebKit on Linux rounds them a step up or down once the portrait has gone over from mixing its
 * letters to copying them, so there a step is the same picture.
 */
const apart = async (page: Page, other: string) =>
  page.evaluate(
    async (two) => {
      const [a, b] = await Promise.all(
        two.map(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
          c.getContext("2d")!.drawImage(image, 0, 0);
          return c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        }),
      );
      let most = a.length === b.length ? 0 : 255;
      for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]));
      return most;
    },
    [await pixels(page), other],
  );
const step = () => (test.info().project.name.includes("webkit") ? 1 : 0);

const COLS = 176;
const ROWS = 54;
const ink = (page: Page, which = 0) =>
  page.evaluate(
    ([cols, rows, which]) => {
      const c = document.querySelectorAll("canvas")[which];
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      const g = new Array<number>(cols * rows).fill(0);
      for (let i = 0; i < d.length; i += 4) {
        const x = (i / 4) % c.width;
        const y = Math.floor(i / 4 / c.width);
        g[Math.min(rows - 1, Math.floor((y / c.height) * rows)) * cols + Math.min(cols - 1, Math.floor((x / c.width) * cols))] += 255 - d[i];
      }
      return g;
    },
    [COLS, ROWS, which],
  );

/**
 * How far the features in `b` (brows, eyes, nose, mouth) lie to the right of those in `a`, in half cells: the shift
 * that lines the two up best. Not the ink's middle: a side turning away fades, so the ink leans the other way.
 */
function shift(a0: number[], b0: number[]) {
  // Blurred over four cells, a letter's own shape is gone, and what is left is the face.
  const blur = (g: number[]) =>
    g.map((_, i) => {
      let sum = 0;
      for (let q = -1; q <= 1; q++) for (let p = -4; p <= 4; p++) sum += g[i + q * COLS + p] ?? 0;
      return sum;
    });
  const [a, b] = [blur(a0), blur(b0)];
  let best = 0;
  let most = -Infinity;
  for (let s = -20; s <= 20; s++) {
    let score = 0;
    for (let r = 14; r < 34; r++) {
      const row = (g: number[], from: number) => g.slice(r * COLS + from, r * COLS + from + 62);
      const [x, y] = [row(a, 57), row(b, 57 + s)];
      const mean = (v: number[]) => v.reduce((p, q) => p + q, 0) / v.length;
      const [mx, my] = [mean(x), mean(y)];
      for (let k = 0; k < x.length; k++) score += (x[k] - mx) * (y[k] - my);
    }
    if (score > most) {
      most = score;
      best = s;
    }
  }
  return best;
}

const away = (page: Page) =>
  page.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: null })));

test.describe("the portrait over time", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1000, height: 700 } } as object);

  test("moves at first, then rests within 5 seconds, drawing nothing more: the frame reduced motion draws", async ({ page }) => {
    await open(page);
    const early = new Set<string>();
    for (let k = 0; k < 6; k++) {
      await page.clock.runFor(250);
      early.add(await pixels(page));
    }
    expect(early.size).toBeGreaterThan(1);
    await page.clock.runFor(5000);
    const rest = await pixels(page);
    const drawn = await fills(page);
    await page.clock.runFor(8000);
    expect(await apart(page, rest)).toBeLessThanOrEqual(step());
    expect(await fills(page)).toBe(drawn);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.runFor(100);
    expect(await apart(page, rest)).toBeLessThanOrEqual(step());
  });

  for (const query of ["", "?lens"])
    test(`as it opens it draws again only what changes, a part of it a frame${query && ", with its depth of field"}`, async ({ page }) => {
      await open(page, query);
      await page.clock.runFor(1500);
      const drew = await parts(page, 100);
      expect(drew.length).toBeGreaterThan(20);
      expect(mean(drew)).toBeLessThan(0.9);
    });

  for (const query of ["", "?lens"])
    test(`what it draws a part at a time is what it would have drawn whole${query && ", with its depth of field"}`, async ({ page }) => {
      await open(page, query);
      await page.clock.runFor(1500);
      // The scan and the glitches come and go meanwhile, and at the end it is drawn whole once: nothing they left is still there.
      await page.evaluate(() => window.keepLast());
      for (let k = 0; k < 40; k++) await page.clock.runFor(100);
      const { most, last } = await page.evaluate(() => window.lastChange());
      expect(last, "the last frame drew all of it").toBe(1);
      expect(most, "a letter's share of 255 that the last frame changed").toBeLessThanOrEqual(12);
    });

  test("taken away as it opens, it draws nothing, and brought back it is whole from its first frame", async ({ page }) => {
    await open(page, "?lens");
    const put = (away: boolean) => page.evaluate((y) => void (document.querySelector("canvas")!.style.translate = y), away ? "0 9000px" : "none");
    const drew = async () => (await parts(page, 10)).length;
    await put(true);
    await expect.poll(drew, "away").toBe(0);
    await put(false);
    await expect.poll(drew, "back").toBeGreaterThan(0);
    expect(await holes(page)).toBe(0);
  });

  test("stopped as soon as it has drawn its first frame, it draws no other", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await open(page, "?lens&stops");
    const drawn = await fills(page);
    await page.clock.runFor(2000);
    expect(await fills(page)).toBe(drawn);
    expect(errors).toEqual([]);
  });

  test("where the browser won't tell a page what is on its canvases, it draws each frame whole, letter by letter", async ({ page }) => {
    // As some do against fingerprinting: every pixel comes back white, which as a letter's ink would be a solid block.
    await page.addInitScript(() => {
      const read = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...a) {
        const got = read.apply(this, a);
        if (!(window as unknown as { honest?: boolean }).honest) got.data.fill(255);
        return got;
      };
    });
    await open(page, "?lens");
    await page.clock.runFor(1500);
    const drew = await parts(page, 50);
    expect(drew.length).toBeGreaterThan(10);
    expect(mean(drew)).toBe(1);
    const inked = await page.evaluate(() => {
      (window as unknown as { honest: boolean }).honest = true;
      const c = document.querySelector("canvas")!;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 200) dark++;
      return dark / (d.length / 4);
    });
    expect(inked).toBeGreaterThan(0.01);
    expect(inked, "letters, not blocks").toBeLessThan(0.2);
  });

  test("once it has rested it draws each frame whole, letter by letter, and a late frame now and then changes nothing", async ({ page }) => {
    await open(page, "?lens");
    await page.clock.runFor(9000);
    await page.mouse.move(990, 690);
    for (let k = 0; k < 4; k++) {
      await page.clock.fastForward(60);
      await page.clock.runFor(34);
    }
    const drew = await parts(page, 20);
    expect(drew.length).toBeGreaterThan(10);
    expect(mean(drew)).toBe(1);
  });

  test("where frames come late one after another it goes back to drawing only what changes, and stays with it", async ({ page }) => {
    await open(page, "?lens");
    await page.clock.runFor(9000);
    for (const [x, y] of [[990, 690], [10, 690]]) {
      await page.mouse.move(x, y);
      if (x === 990) await late(page);
      const drew = await parts(page, 20);
      expect(drew.length).toBeGreaterThan(10);
      expect(mean(drew)).toBeLessThan(0.95);
      await page.clock.runFor(9000);
    }
  });

  test("on a slow computer it is whole from the first frame of a turn, after a rest too", async ({ page }) => {
    await open(page, "?lens");
    await late(page);
    await page.clock.runFor(9000);
    await page.mouse.move(990, 690);
    for (let frame = 0; frame < 6; frame++) {
      await page.clock.runFor(34);
      expect(await holes(page), `frame ${frame + 1}`).toBe(0);
    }
  });

  test("slow or not, it comes to the same picture, facing front, turned, and facing front again", async ({ page }) => {
    const seen: string[][] = [];
    for (const slow of [false, true]) {
      await open(page, "?lens");
      if (slow) await late(page);
      const at: string[] = [];
      await page.clock.runFor(9000);
      at.push(await pixels(page));
      await page.mouse.move(990, 690);
      await page.clock.runFor(9000);
      at.push(await pixels(page));
      await away(page);
      await page.clock.runFor(9000);
      at.push(await pixels(page));
      seen.push(at);
      await page.mouse.move(0, 0);
    }
    expect(seen[1][0] === seen[0][0], "facing front").toBe(true);
    expect(seen[1][1] === seen[0][1], "turned").toBe(true);
    expect(seen[1][2] === seen[0][0], "facing front again").toBe(true);
    expect(seen[0][1]).not.toBe(seen[0][0]);
  });

  test("turns toward the pointer anywhere on the page, and back to the front when it leaves", async ({ page }) => {
    await open(page);
    await page.clock.runFor(7000);
    const front = await pixels(page);
    const face = await ink(page);
    await page.mouse.move(990, 690);
    await page.clock.runFor(4000);
    const right = shift(face, await ink(page));
    await page.mouse.move(2, 690);
    await page.clock.runFor(4000);
    const left = shift(face, await ink(page));
    expect(right, `right ${right}, left ${left}`).toBeGreaterThanOrEqual(4);
    expect(left, `right ${right}, left ${left}`).toBeLessThanOrEqual(-3);
    await away(page);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
  });

  test("arrives through mixed signs, not typed in the first letter of its words", async ({ page }) => {
    await open(page);
    // Halfway through its opening most letters are still changing. At rest one letter in twenty or so is the first.
    await page.clock.runFor(700);
    const signs = await page.evaluate(
      ([cols, rows]) => {
        const c = document.querySelector("canvas")!;
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        const seen: Record<string, number> = {};
        // A letter's own shape, whatever its strength: which of its cell's pixels have at least half as much ink as the darkest.
        for (let r = 0; r < rows; r++)
          for (let q = 0; q < cols; q++) {
            const [x, y] = [Math.round((q * c.width) / cols), Math.round((r * c.height) / rows)];
            const cell: number[] = [];
            for (let v = 0; v < Math.floor(c.height / rows); v++) for (let u = 0; u < Math.floor(c.width / cols); u++) cell.push(255 - d[4 * ((y + v) * c.width + x + u)]);
            const most = Math.max(...cell);
            if (most < 100) continue;
            const shape = cell.map((ink) => (ink > most / 2 ? 1 : 0)).join("");
            seen[shape] = (seen[shape] ?? 0) + 1;
          }
        return Object.values(seen);
      },
      [COLS / 2, ROWS / 2],
    );
    const all = signs.reduce((sum, n) => sum + n, 0);
    expect(all).toBeGreaterThan(100);
    expect(signs.length).toBeGreaterThan(20);
    expect(Math.max(...signs) / all).toBeLessThan(0.15);
  });

  for (const query of ["", "?shape"])
    test(`the shoulders keep still as the head turns${query && ", its shape given"}`, async ({ page }) => {
      await open(page, query);
      await page.clock.runFor(7000);
      const front = await ink(page);
      await page.mouse.move(990, 690);
      await page.clock.runFor(4000);
      const turned = await ink(page);
      expect(shift(front, turned)).toBeGreaterThanOrEqual(4);
      // A cell has 24 pixels at most: a step in each is the same shoulder (see apart). A letter gone from it is hundreds.
      const moved = turned.slice(49 * COLS).map((dark, i) => Math.abs(dark - front[49 * COLS + i]));
      expect(Math.max(...moved)).toBeLessThanOrEqual(24 * step());
    });

  /** The visitor turns the mouse's wheel, over nothing that scrolls. */
  const here = (page: Page) => page.evaluate(() => void window.dispatchEvent(new WheelEvent("wheel")));
  const head = bustShape.depth.trim().split("\n");
  for (const query of ["?shape&roll", "?lens&roll"])
    test(`words roll once the pointer has rested a second, for five at most: ${query}`, async ({ page }) => {
      await open(page, query);
      await page.clock.runFor(9000);
      const rest = await pixels(page);
      const still = await ink(page);
      const drawn = await fills(page);
      await page.clock.runFor(5000);
      expect(await fills(page), "at rest it draws nothing").toBe(drawn);
      const [onHead, onBody] = [new Set<number>(), new Set<number>()];
      for (let time = 0; time < 3; time++) {
        await here(page);
        await page.clock.runFor(950);
        expect(await apart(page, rest), "within the second").toBeLessThanOrEqual(step());
        let [most, all] = [0, 0];
        for (let k = 0; k < 24; k++) {
          await page.clock.runFor(200);
          const now = await ink(page);
          const moved = now.map((x, i) => (Math.abs(x - still[i]) > 60 ? i : -1)).filter((i) => i >= 0);
          for (const i of moved) (head[Math.floor(i / COLS)][(i % COLS) >> 1] === "." ? onBody : onHead).add(i);
          most = Math.max(most, moved.length);
          all += moved.length;
        }
        expect(all).toBeGreaterThan(20);
        expect(most, "sparingly").toBeLessThan((ROWS * COLS) / 20);
        // Five seconds of it, and it is the portrait at rest again, pixel for pixel, and draws no more.
        await page.clock.runFor(400);
        expect(await apart(page, rest)).toBeLessThanOrEqual(step());
      }
      expect(Math.min(onHead.size, onBody.size), "all over the picture").toBeGreaterThan(0);
      const after = await fills(page);
      await page.clock.runFor(5000);
      expect(await fills(page)).toBe(after);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.clock.runFor(100);
      expect(await apart(page, rest)).toBeLessThanOrEqual(step());
      await here(page);
      await page.clock.runFor(3000);
      expect(await apart(page, rest), "with reduced motion nothing rolls").toBeLessThanOrEqual(step());
    });

  test("a word that rolls leaves the letters round it as they were, larger than their line or not", async ({ page }) => {
    await open(page, "?lens&roll");
    await page.clock.runFor(9000);
    const rest = await pixels(page);
    for (let time = 0; time < 14; time++) {
      await here(page);
      await page.clock.runFor(6400);
      expect(await apart(page, rest), `play ${time}`).toBeLessThanOrEqual(step());
    }
  });

  test("no word starts while the pointer moves, nor for a scroll the page makes itself, a key, or a pointer told of where it was", async ({ page }) => {
    await open(page, "?shape&roll");
    await page.evaluate(() => window.change({ turn: false }));
    await page.mouse.move(2, 2);
    await page.clock.runFor(14000);
    const rest = await pixels(page);
    for (let k = 0; k < 10; k++) {
      await here(page);
      await page.clock.runFor(700);
      expect(await apart(page, rest), `moving, ${k}`).toBeLessThanOrEqual(step());
    }
    await page.clock.runFor(9000);
    expect(await apart(page, rest)).toBeLessThanOrEqual(step());
    await page.evaluate(() => {
      const box = document.body.appendChild(document.createElement("div"));
      box.style.cssText = "position:fixed;left:0;top:0;width:9px;height:9px;overflow:auto";
      box.innerHTML = "<p style='height:99px'></p>";
      box.scrollTop = 40;
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 2, clientY: 2 }));
    });
    await page.keyboard.press("Shift");
    for (let k = 0; k < 12; k++) {
      await page.clock.runFor(400);
      expect(await apart(page, rest), `by itself, ${k}`).toBeLessThanOrEqual(step());
    }
  });

  test("words roll on the head as it is turned, and leave it as it was", async ({ page }) => {
    await open(page, "?lens&roll");
    await page.clock.runFor(9000);
    await page.mouse.move(2, 300);
    await page.clock.runFor(950);
    const turned = await pixels(page);
    const seen = new Set<string>();
    for (let k = 0; k < 24; k++) {
      await page.clock.runFor(200);
      seen.add(await pixels(page));
    }
    expect(seen.size).toBeGreaterThan(8);
    await page.clock.runFor(500);
    expect(await apart(page, turned)).toBeLessThanOrEqual(step());
  });

  test("no word rolls where something else on the page covers it", async ({ page }) => {
    await open(page, "?shape&roll");
    await page.clock.runFor(9000);
    const rest = await pixels(page);
    const drawn = await fills(page);
    const cover = (width: string) =>
      page.evaluate((width) => {
        const over = document.querySelector<HTMLElement>("#over") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "over" }));
        over.style.cssText = `position:fixed;inset:0 auto 0 0;width:${width}`;
      }, width);
    /** How many pixels are no longer as they were at rest, left and right of a line down the canvas's middle. */
    const changed = () =>
      page.evaluate(async (rest) => {
        const canvas = document.querySelector("canvas")!;
        const was = Object.assign(new Image(), { src: rest });
        await was.decode();
        const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height }).getContext("2d")!;
        copy.drawImage(was, 0, 0);
        const [a, b] = [copy, canvas.getContext("2d")!].map((c) => c.getImageData(0, 0, canvas.width, canvas.height).data);
        const sides = [0, 0];
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8) sides[Number((i / 4) % canvas.width >= canvas.width / 2)]++;
        return sides;
      }, rest);
    await cover("100%");
    await here(page);
    await page.clock.runFor(5000);
    expect(await fills(page), "covered whole, it draws nothing").toBe(drawn);
    const middle = await page.evaluate(() => {
      const r = document.querySelector("canvas")!.getBoundingClientRect();
      return r.left + r.width / 2;
    });
    await cover(`${middle}px`);
    await here(page);
    const sides = [0, 0];
    for (let k = 0; k < 50; k++) {
      await page.clock.runFor(100);
      (await changed()).forEach((n, side) => (sides[side] += n));
    }
    expect(sides[0], "the covered half").toBe(0);
    expect(sides[1], "the half that is seen").toBeGreaterThan(100);
    // All but its last rows covered, too few words are left to be seen for any to roll.
    await page.clock.runFor(4000);
    await page.evaluate(() => {
      const r = document.querySelector("canvas")!.getBoundingClientRect();
      document.querySelector<HTMLElement>("#over")!.style.cssText = `position:fixed;inset:0 0 auto 0;height:${r.bottom - r.height / 30}px`;
    });
    await here(page);
    for (let k = 0; k < 20; k++) {
      await page.clock.runFor(300);
      expect(await changed(), "a strip").toEqual([0, 0]);
    }
  });

  test("covered whole by something else on the page it hardly draws, and is where it was going once it is seen", async ({ page }) => {
    await open(page, "?lens");
    await page.clock.runFor(9000);
    const cover = (on: boolean) =>
      page.evaluate((on) => {
        const over = document.querySelector<HTMLElement>("#over") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "over" }));
        over.style.cssText = on ? "position:fixed;inset:0" : "display:none";
      }, on);
    const go = async (x: number) => {
      const before = await fills(page);
      for (let k = 0; k < 20; k++) {
        await page.mouse.move(x + k, 300);
        await page.clock.runFor(50);
      }
      await page.clock.runFor(1500);
      return (await fills(page)) - before;
    };
    const free = await go(600);
    const turned = await pixels(page);
    await go(900);
    await cover(true);
    expect(await go(600)).toBeLessThan(free / 4);
    await cover(false);
    expect(await apart(page, turned)).toBeLessThanOrEqual(step());
  });

  test("covered whole from the start, it makes its letters in a few draws, and doesn't stay up for them", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { canvases: number };
      w.canvases = 0;
      const make = document.createElement.bind(document);
      document.createElement = ((tag: string, o?: ElementCreationOptions) => {
        if (tag === "canvas") w.canvases++;
        return make(tag, o);
      }) as typeof document.createElement;
      document.addEventListener("DOMContentLoaded", () => {
        document.body.appendChild(make("div")).style.cssText = "position:fixed;inset:0;z-index:1";
      });
    });
    await open(page, "?lens");
    const made = () => page.evaluate(() => (window as unknown as { canvases: number }).canvases);
    await page.clock.runFor(1000);
    const soon = await made();
    await page.clock.runFor(9000);
    expect(soon, "made in its first three seconds, of all").toBe(await made());
    const drawn = await fills(page);
    await page.clock.runFor(5000);
    expect(await fills(page)).toBe(drawn);
  });

  test("it keeps no letters it no longer draws: each time its colours change, the old ones' canvases are emptied", async ({ page }) => {
    await page.addInitScript(() => {
      const made: WeakRef<HTMLCanvasElement>[] = [];
      const make = document.createElement.bind(document);
      document.createElement = ((tag: string, o?: ElementCreationOptions) => {
        const el = make(tag, o);
        if (tag === "canvas") made.push(new WeakRef(el as unknown as HTMLCanvasElement));
        return el;
      }) as typeof document.createElement;
      (window as unknown as { kept: () => number }).kept = () => made.reduce((sum, ref) => sum + (ref.deref()?.width ?? 0) * (ref.deref()?.height ?? 0), 0);
    });
    await open(page, "?lens");
    await page.clock.runFor(9000);
    const kept = () => page.evaluate(() => (window as unknown as { kept: () => number }).kept());
    const once = await kept();
    expect(once).toBeGreaterThan(0);
    for (const colour of ["#234", "#432", "#243"]) {
      await page.evaluate((c) => document.querySelector("canvas")!.style.setProperty("--ink", c), colour);
      await page.evaluate(() => document.documentElement.classList.toggle("dark"));
      await page.clock.runFor(4000);
    }
    expect(await kept()).toBeLessThan(once * 1.3);
  });

  test("no word rolls unless it is asked to, nor once it is told to stop", async ({ page }) => {
    await open(page, "?shape");
    await page.clock.runFor(7000);
    const rest = await pixels(page);
    const moves = async () => {
      await here(page);
      const seen = new Set<string>();
      for (let k = 0; k < 10; k++) {
        await page.clock.runFor(300);
        seen.add(await pixels(page));
      }
      return seen.size > 1;
    };
    expect(await moves()).toBe(false);
    await page.evaluate(() => window.change({ roll: true }));
    expect(await moves()).toBe(true);
    await page.evaluate(() => window.change({ roll: false }));
    await page.clock.runFor(100);
    expect(await apart(page, rest)).toBeLessThanOrEqual(step());
    expect(await moves()).toBe(false);
  });

  test("given its shape, it faces front as it does without one, letter for letter", async ({ page }) => {
    await open(page);
    await page.clock.runFor(7000);
    const front = await pixels(page);
    await open(page, "?shape");
    await page.clock.runFor(7000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
    // And once it has turned and come back.
    await page.mouse.move(990, 20);
    await page.clock.runFor(1000);
    expect(await apart(page, front)).toBeGreaterThan(100);
    await away(page);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
  });

  test("asked for less motion in the middle of a turn, it faces front at once, and rests", async ({ page }) => {
    await open(page, "?lens&roll");
    await page.clock.runFor(9000);
    const front = await pixels(page);
    await page.mouse.move(990, 20);
    await page.clock.runFor(120);
    expect(await pixels(page)).not.toBe(front);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.runFor(100);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
    const drawn = await fills(page);
    await page.clock.runFor(3000);
    expect(await fills(page)).toBe(drawn);
  });

  test("gathers speed: its first frame goes a sixth as far as its first tenth of a second, at most", async ({ page }) => {
    await open(page);
    await page.clock.runFor(7000);
    const front = await ink(page);
    const changed = async () => (await ink(page)).reduce((sum, x, i) => sum + Math.abs(x - front[i]), 0);
    await page.mouse.move(990, 350);
    await page.clock.runFor(17);
    const first = await changed();
    await page.clock.runFor(100);
    expect(first).toBeLessThan((await changed()) / 6);
  });

  test("two on a page each turn about their own middle: toward a pointer between them, one right and one left", async ({ page }) => {
    await open(page, "?pair");
    await page.locator("body[data-second]").waitFor({ state: "attached" });
    await page.clock.runFor(7000);
    const [first, second] = [await ink(page, 0), await ink(page, 1)];
    await page.mouse.move(500, 690);
    await page.clock.runFor(4000);
    expect(shift(first, await ink(page, 0))).toBeGreaterThanOrEqual(2);
    expect(shift(second, await ink(page, 1))).toBeLessThanOrEqual(-2);
  });

  test("told to turn no more, it eases back to the front, and told to again, it turns", async ({ page }) => {
    await open(page);
    await page.clock.runFor(7000);
    const front = await pixels(page);
    await page.mouse.move(990, 690);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeGreaterThan(100);
    await page.evaluate(() => window.change({ turn: false }));
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
    await page.mouse.move(980, 680);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
    await page.evaluate(() => window.change({ turn: true }));
    await page.mouse.move(990, 690);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeGreaterThan(100);
  });

  test("with its turn off it faces front wherever the pointer goes", async ({ page }) => {
    await open(page, "?turn=off");
    await page.clock.runFor(7000);
    const front = await pixels(page);
    await page.mouse.move(990, 690);
    await page.clock.runFor(4000);
    expect(await apart(page, front)).toBeLessThanOrEqual(step());
  });

  test("stopped before it could draw, it never draws", async ({ page }) => {
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);
    await page.goto(PAGE + "?stop");
    await page.locator("body[data-ready]").waitFor({ state: "attached" });
    await page.clock.runFor(4000);
    expect(await fills(page)).toBe(0);
  });

  test("stopped once drawn, it draws no more, and listens to nothing", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.stop());
    const drawn = await fills(page);
    await page.mouse.move(300, 200);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.clock.runFor(4000);
    expect(await fills(page)).toBe(drawn);
  });

  for (const turn of ["on", "off"])
    test(`on a touch screen, its turn ${turn}, it ${turn === "on" ? "sways, then faces front" : "never sways"}`, async ({ browser, baseURL }) => {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 400, height: 700 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });
      const page = await ctx.newPage();
      await open(page, `?turn=${turn}`);
      const seen: number[][] = [];
      for (let k = 0; k < 6; k++) {
        await page.clock.runFor(500);
        seen.push(await ink(page));
      }
      await page.clock.runFor(6000);
      const front = await ink(page);
      const most = Math.max(...seen.slice(2).map((g) => Math.abs(shift(front, g))));
      if (turn === "on") expect(most).toBeGreaterThanOrEqual(2);
      else expect(most).toBe(0);
      await ctx.close();
    });
});

test("with reduced motion it draws one frame, facing front, and the pointer moves nothing", async ({ page }) => {
  await page.goto(PAGE);
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  await page.waitForTimeout(300);
  const drawn = await fills(page);
  const front = await pixels(page);
  await page.mouse.move(790, 590);
  await page.waitForTimeout(500);
  expect(await apart(page, front)).toBeLessThanOrEqual(step());
  expect(await fills(page)).toBe(drawn);
});

test("asked for less motion while it turns, on the page's own clock, it faces front", async ({ page }) => {
  await page.goto(PAGE + "?shape");
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  const front = await pixels(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  for (let k = 0; k < 12; k++) {
    await page.mouse.move(400 + 30 * k, 40 + 20 * k);
    await page.waitForTimeout(30);
  }
  expect(await pixels(page)).not.toBe(front);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => apart(page, front), { timeout: 2000 }).toBeLessThanOrEqual(step());
});

test("off the screen's side when it draws, it is whole once the page is scrolled to it", async ({ page }) => {
  await page.goto(PAGE + "?aside");
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  /** The share of ink in the canvas's right quarter, over its left quarter's: a bust is the same on both sides. */
  const sides = () =>
    page.evaluate(() => {
      const c = document.querySelector("canvas")!;
      const w = Math.floor(c.width / 4);
      const ink = (x: number) => {
        const d = c.getContext("2d")!.getImageData(x, 0, w, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) n += 255 - d[i];
        return n;
      };
      return ink(c.width - w) / ink(0);
    });
  expect(await sides(), "it draws no letter off the screen").toBeLessThan(0.3);
  await page.evaluate(() => window.scrollTo(700, 0));
  await expect.poll(sides).toBeGreaterThan(0.8);
});

for (const [how, move] of [
  ["at once", "translateX(-600px)"],
  ["over a moment", "translateX(-600px);transition:transform 0.3s"],
] as const)
  test(`off the screen's side when it draws, it is whole once it is moved onto it ${how}, without a scroll`, async ({ page }) => {
    await page.goto(PAGE + "?aside");
    await page.locator("body[data-drawn]").waitFor({ state: "attached" });
    await page.waitForTimeout(200);
    await page.evaluate((css) => (document.querySelector("canvas")!.style.cssText += `;transform:${css}`), move);
    // How far the first ink is from the canvas's left side, and the last from its right: a bust is as wide on both.
    // Each look waits for a frame: the browser says what has moved as it draws one, and a slow machine showing a page
    // where nothing else happens may draw none.
    const bare = () =>
      page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        const c = document.querySelector("canvas")!;
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        const inked = (x: number) => Array.from({ length: c.height }, (_, y) => d[(y * c.width + x) * 4]).some((v) => v < 200);
        const xs = Array.from({ length: c.width }, (_, x) => x);
        return { left: xs.findIndex(inked), right: xs.reverse().findIndex(inked) };
      });
    await expect.poll(async () => (await bare()).right).toBeLessThanOrEqual((await bare()).left + 8);
  });

test("started twice on one canvas, one portrait draws", async ({ page }) => {
  const redraws = async (query: string) => {
    await page.goto(PAGE + query);
    await page.locator("body[data-drawn]").waitFor({ state: "attached" });
    await page.waitForTimeout(300);
    const before = await fills(page);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.waitForTimeout(200);
    return (await fills(page)) - before;
  };
  const once = await redraws("");
  expect(once).toBeGreaterThan(0);
  expect(await redraws("?twice")).toBe(once);
});

for (const [what, query, draws] of [
  ["no words", "?bad", false],
  ["a selector that isn't one", "?within=%5B%5B", true],
] as const)
  test(`given ${what}, it says so in the console, and the page goes on`, async ({ page }) => {
    const said: string[] = [];
    const thrown: string[] = [];
    page.on("console", (m) => m.type() === "error" && said.push(m.text()));
    page.on("pageerror", (e) => thrown.push(e.message));
    await page.goto(PAGE + query);
    await expect.poll(() => said.filter((t) => t.includes("word-portrait"))).toHaveLength(1);
    if (draws) await page.locator("body[data-drawn]").waitFor({ state: "attached" });
    else expect(await fills(page)).toBe(0);
    expect(thrown).toEqual([]);
  });
