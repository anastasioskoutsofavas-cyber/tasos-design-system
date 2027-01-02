// A visited work item is drawn in the grey and struck through, the same in React and Astro. Only Chromium's full
// browser keeps the visits it draws, and only in a profile of its own: Chromium's headless shell and Playwright's WebKit
// draw every link as unvisited, so this test opens its own browser, and runs once. (Safari is checked by hand.)
import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { astroPage, compiledPages, reactPage } from "./helpers.js";

type Mark = { from: number; to: number; colour: number[] };

/**
 * The marks down the one-pixel column through the middle of the name's "." (empty but for its dot, so a line across
 * the letters shows there as a mark of its own above it): each run of pixels not the ground's, top to bottom.
 */
async function marks(page: Page, name: Locator): Promise<Mark[]> {
  const at = await name.evaluate((a) => {
    const text = a.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, text.data.indexOf("."));
    range.setEnd(text, text.data.indexOf(".") + 1);
    const dot = range.getBoundingClientRect();
    const box = a.getBoundingClientRect();
    return { x: Math.floor(dot.left + dot.width / 2), y: Math.floor(box.top), height: Math.ceil(box.height) };
  });
  const png = await page.screenshot({ clip: { x: at.x, y: at.y, width: 1, height: at.height }, animations: "disabled" });
  const column: number[][] = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    const data = context.getImageData(0, 0, 1, img.height).data;
    return Array.from({ length: img.height }, (_, y) => [data[y * 4]!, data[y * 4 + 1]!, data[y * 4 + 2]!]);
  }, png.toString("base64"));
  const ground = column[0]!;
  const runs: Mark[] = [];
  column.forEach((p, y) => {
    if (p.reduce((sum, v, i) => sum + Math.abs(v - ground[i]!), 0) <= 30) return;
    const last = runs.at(-1);
    if (last && last.to === y - 1) last.to = y;
    else runs.push({ from: y, to: y, colour: p });
  });
  return runs;
}

/** A token's colour on the page, as [r, g, b]. */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((token) => {
    const probe = document.createElement("i");
    probe.style.color = `var(${token})`;
    document.body.append(probe);
    const rgb = getComputedStyle(probe).color.match(/\d+/g)!.slice(0, 3).map(Number);
    probe.remove();
    return rgb;
  }, token);

const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 40);

test("a visited work item is drawn in the grey", async ({ browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium's full browser draws visited links in a test");
  const profile = mkdtempSync(join(tmpdir(), "visits-"));
  const browser = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    viewport: { width: 800, height: 600 },
    // Twice the pixels: at one a pixel apart, the line and the dot under it would read as one mark.
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  try {
    const page = browser.pages()[0] ?? (await browser.newPage());
    const visited: Buffer[] = [];
    for (const url of [reactPage("work-item/row"), astroPage("work-item/row")]) {
      await page.goto(url);
      const name = page.locator("[data-part='work-item-name']");
      await page.evaluate(() => document.fonts.ready);
      const before = await name.screenshot({ animations: "disabled" });
      // The name links to a fragment of its own page: following it visits it.
      await name.click();
      await expect(page).toHaveURL(/#notes$/);
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await expect.poll(async () => (await name.screenshot({ animations: "disabled" })).equals(before)).toBe(false);
      visited.push(await name.screenshot({ animations: "disabled" }));

      // Struck through in the grey: a mark of its own above the dot, across the middle of the small letters.
      const muted = await tokenColour(page, "--color-muted");
      const struck = await marks(page, name);
      expect(struck.length, `${url}: ${JSON.stringify(struck)}`).toBe(2);
      expect(near(struck[0]!.colour, muted), `${url}: ${struck[0]!.colour}`).toBe(true);
      expect(struck[1]!.from - struck[0]!.to, url).toBeGreaterThan(1);

      // Under the pointer it is a link like any other: the action colour, underlined below the letters, no strike.
      await name.hover();
      const action = await tokenColour(page, "--color-action");
      await expect.poll(async () => near((await marks(page, name)).at(-1)!.colour, action), url).toBe(true);
      const hovered = await marks(page, name);
      expect(hovered.some((m) => m.from <= struck[0]!.to && m.to >= struck[0]!.from), url).toBe(false);
      await page.mouse.move(0, 0);
    }
    expect(visited[0]!.equals(visited[1]!)).toBe(true);
  } finally {
    await browser.close();
    rmSync(profile, { recursive: true, force: true });
  }
});

// With forced colours on (Windows High Contrast), the browser paints every line in the link's own colour, the one in
// the paper's colour too: so there no line is drawn across a name, and under the pointer it is underlined as any link.
// Chromium alone emulates forced colours.
test.describe("with forced colours on", () => {
  // Twice the pixels: at one, a line across the letters and the dot under it would read as one mark.
  test.use({ deviceScaleFactor: 2 });

  test("a work item is not struck through, and is underlined under the pointer", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chromium emulates forced colours");
    await page.emulateMedia({ forcedColors: "active" });
    for (const id of ["work-item/row", "work-item/card"]) {
      for (const url of [reactPage(id), astroPage(id)]) {
        await page.goto(url);
        const name = page.locator("[data-part='work-item-name']");
        await page.evaluate(() => document.fonts.ready);
        // The dot alone: nothing across the letters.
        expect(await marks(page, name), url).toHaveLength(1);
        // Under the pointer: a line of its own below the dot.
        await name.hover();
        await expect.poll(async () => (await marks(page, name)).length, url).toBe(2);
        const [dot, line] = await marks(page, name);
        expect(line!.from - dot!.to, url).toBeGreaterThan(1);
        await page.mouse.move(0, 0);
      }
    }
  });
});

// The name is the link, and its whole piece opens it: as a row too, where only the name's own words did once.
for (const [framework, at] of [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const) {
  test(`the whole piece opens it, as a row and as a card: ${framework}`, async ({ page }) => {
    for (const id of ["work-item/row", "work-item/row-long", "work-item/card"]) {
      await page.goto(at(id));
      const item = page.locator("[data-part='work-item']");
      await item.waitFor();
      const opens = await item.evaluate((item) => {
        const box = item.getBoundingClientRect();
        const points = [0.02, 0.25, 0.5, 0.75, 0.98].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [box.left + box.width * x, box.top + box.height * y] as const));
        return points.map(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href") ?? null);
      });
      expect(opens, id).toEqual(opens.map(() => "#notes"));
      // Anywhere on it, the pointer shows what it opens: the name, in the action colour and underlined.
      const name = item.locator("[data-part='work-item-name']");
      const rest = await name.evaluate((e) => getComputedStyle(e).color);
      const box = (await item.boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.8);
      await expect.poll(() => name.evaluate((e) => getComputedStyle(e).color), id).not.toBe(rest);
      await page.mouse.move(0, 0);
    }
  });
}

// What was done comes two characters after the types. Where it doesn't fit beside them it starts a line, and that line
// starts at the same edge as the others: the gap stays behind, at the end of the line above.
for (const [framework, at] of [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const) {
  test(`a line that starts with what was done starts at the edge: ${framework}`, async ({ page }) => {
    await page.goto(at("work-item/row"));
    const tags = page.locator("[data-part='work-item-tags']");
    await tags.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const drawn = await tags.evaluate((tags: HTMLElement) => {
      const did = tags.querySelector("[data-part='work-item-did']")!;
      const types = tags.querySelectorAll("[data-type]");
      const text = document.createTreeWalker(did, NodeFilter.SHOW_TEXT);
      let first = text.nextNode() as Text;
      while (!first.data.trim()) first = text.nextNode() as Text;
      const letter = document.createRange();
      const start = first.data.search(/\S/);
      letter.setStart(first, start);
      letter.setEnd(first, start + 1);
      const probe = document.createElement("span");
      probe.style.cssText = "position: absolute; white-space: nowrap";
      probe.textContent = "0".repeat(100);
      tags.append(probe);
      const ch = probe.getBoundingClientRect().width / 100;
      probe.remove();
      const at = (width: number) => {
        tags.style.width = `${width}ch`;
        const [l, last, edge] = [letter, types[types.length - 1]!, tags].map((x) => x.getBoundingClientRect());
        const fromEdge = (l!.left - edge!.left) / ch;
        return { width, below: l!.top > last!.top + 4, fromEdge, gap: (l!.left - last!.right) / ch };
      };
      const lines = Array.from({ length: 25 }, (_, i) => at(i + 16.5));
      tags.style.whiteSpace = "nowrap";
      return { lines, whole: at(16.5) };
    });
    // "product website" is 15 characters, "Notes," 6: from 23 on it fits beside them. (Half a character over each time,
    // so that no width fits to the very pixel, which the browsers round each in its own way.)
    for (const line of drawn.lines) {
      expect(line.below, JSON.stringify(line)).toBe(line.width < 23);
      // To the pixel: WebKit tells a letter's place in whole ones.
      expect(Math.abs(line.below ? line.fromEdge : line.gap - 2), JSON.stringify(line)).toBeLessThan(0.15);
    }
    // A page that lets no line break gets none here either.
    expect(drawn.whole.below, JSON.stringify(drawn.whole)).toBe(false);
  });
}
