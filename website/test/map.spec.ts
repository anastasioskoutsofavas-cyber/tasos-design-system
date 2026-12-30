// The map: every part is on it and leads to its page, and pointing at one lights its whole chain and nothing else.
import { BASE } from "../address.js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const HOME = BASE;
const LIGHTS = ["colours", "corners", "diagram", "lights", "live-site", "nav", "terminal-sizes", "title-bar"];
const wide = { width: 1440, height: 900 };
const map = (page: Page) => page.getByRole("region", { name: "The map" });
const item = (page: Page, id: string) => map(page).locator(`a[data-id="${id}"]`);
/** What is lit is said by colour: the action colour round a chip, and along a line. */
const lit = (page: Page, what: "a[data-id]" | "path[data-line]", property: "borderTopColor" | "stroke") =>
  map(page).locator(what).evaluateAll((all, property) => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = "var(--color-action)";
    const action = getComputedStyle(probe).color;
    probe.remove();
    return all
      .filter((x) => getComputedStyle(x.querySelector("[data-part='chip']") ?? x)[property] === action)
      .map((x) => (x as HTMLElement).dataset.id ?? (x as unknown as SVGElement).dataset.line!)
      .sort();
  }, property);
const chips = (page: Page) => lit(page, "a[data-id]", "borderTopColor");
const lines = (page: Page) => lit(page, "path[data-line]", "stroke");

test("each column's list has the column's name", async ({ page }) => {
  await page.goto(HOME);
  for (const name of ["tokens", "atoms", "molecules", "organisms", "live site"]) await expect(map(page).getByRole("list", { name, exact: true })).toHaveCount(1);
});

test.describe("with room", () => {
  test.use({ viewport: wide });

  test("pointing at a part lights its whole chain, joined by lines, and nothing else", async ({ page }) => {
    await page.goto(HOME);
    expect(await chips(page)).toEqual([]);
    await item(page, "lights").hover();
    await expect.poll(() => chips(page)).toEqual(LIGHTS);
    await expect.poll(() => lines(page)).toEqual([
      "colours>lights", "corners>lights", "diagram>live-site", "lights>live-site", "lights>title-bar", "nav>live-site",
      "terminal-sizes>lights", "title-bar>diagram", "title-bar>live-site", "title-bar>nav",
    ]);
    await expect(map(page)).toContainText("A window's three lights, in outline.");
    await page.mouse.move(2, 2);
    await expect.poll(() => chips(page)).toEqual([]);
    await expect.poll(() => lines(page)).toEqual([]);
  });

  for (const viewport of [wide, { width: 1280, height: 720 }, { width: 1120, height: 800 }])
    test(`what is pointed at is said over the map, on the first screen, and the map stays where it is, at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(HOME);
      await expect(map(page).locator(".hint")).toBeInViewport({ ratio: 1 });
      const top = () => item(page, "lights").evaluate((a) => a.getBoundingClientRect().top + scrollY);
      const before = await top();
      // The one that is pointed at is said, wherever it stands: the first and the last of each column.
      const ends = await map(page).locator(".column").evaluateAll((all) => all.flatMap((c) => { const ids = [...c.querySelectorAll<HTMLElement>("a[data-id]")].map((a) => a.dataset.id!); return [...new Set([ids[0], ids.at(-1)!])]; }));
      expect(ends).toHaveLength(9);
      for (const id of ends) {
        await item(page, id).hover();
        await expect(map(page).locator(`[data-about="${id}"]`), id).toBeVisible();
        expect(await top(), `${id}: the map moved`).toBe(before);
      }
      // Every sentence is one line, so none can move the map.
      const lines = await map(page).locator("[data-about]").evaluateAll((all) => all.filter((p) => { (p as HTMLElement).style.display = "block"; const two = p.getBoundingClientRect().height > 1.5 * parseFloat(getComputedStyle(p).lineHeight); (p as HTMLElement).style.display = ""; return two; }).map((p) => p.textContent));
      expect(lines).toEqual([]);
      // At the size a laptop has, the sentence can be read without scrolling away from the part.
      if (viewport !== wide) return;
      await page.evaluate(() => scrollTo(0, 0));
      await item(page, "message").hover();
      await expect(map(page).locator('[data-about="message"]')).toBeInViewport({ ratio: 1 });
    });

  test("the keyboard lights the same chain, and the pointer has the say over it", async ({ page, browserName }) => {
    await page.goto(HOME);
    await item(page, "link").focus();
    // Safari's Tab leaves links out unless Option is held.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab");
    await expect(item(page, "lights")).toBeFocused();
    await expect.poll(() => chips(page)).toEqual(LIGHTS);
    await item(page, "key").hover();
    await expect.poll(() => chips(page)).toEqual(["key"]);
  });

  test("what steps back can still be read, and no line runs over it", async ({ page }) => {
    for (const theme of ["light", "dark"]) {
      await page.goto(HOME);
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
      await item(page, "window").focus();
      await item(page, "window").hover();
      const aside = item(page, "question-picker");
      await expect(aside.locator("[data-part='chip']")).toHaveCSS("color", theme === "light" ? "rgb(102, 102, 102)" : "rgb(168, 168, 168)");
await expect(aside.locator("[data-part='chip']")).toHaveCSS("background-color", theme === "light" ? "rgb(255, 255, 255)" : "rgb(24, 24, 24)");
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
  });

  test("the pointer finds no gap between two chips in a column", async ({ page }) => {
    await page.goto(HOME);
    const [above, below] = await Promise.all(["glyph", "key"].map(async (id) => (await item(page, id).boundingBox())!));
    expect(below.y - (above.y + above.height)).toBeLessThan(1);
  });

  test("each line starts and ends at its two chips", async ({ page }) => {
    await page.goto(HOME);
    const off = await map(page).evaluate((root) => {
      const box = (id: string) => root.querySelector(`a[data-id="${id}"]`)!.getBoundingClientRect();
      const near = (p: DOMPoint, r: DOMRect) => p.y > r.top && p.y < r.bottom && Math.min(Math.abs(p.x - r.left), Math.abs(p.x - r.right)) < 2;
      return [...root.querySelectorAll<SVGPathElement>("path[data-line]")]
        .filter((path) => {
          const [from, to] = path.dataset.line!.split(">");
          const at = (n: number) => { const q = path.getPointAtLength(n); return new DOMPoint(q.x, q.y).matrixTransform(path.getScreenCTM()!); };
          return !near(at(0), box(from)) || !near(at(path.getTotalLength()), box(to));
        })
        .map((path) => path.dataset.line);
    });
    expect(off).toEqual([]);
  });
});

test("a press opens the part's page, which says the same chain in words", async ({ page }) => {
  await page.goto(HOME);
  await item(page, "title-bar").click();
  await expect(page).toHaveURL(`${HOME}title-bar/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("TitleBar");
  await expect(page.getByRole("list", { name: "Made of" }).getByRole("link")).toHaveText(["Lights"]);
  await expect(page.getByRole("list", { name: "Used in" }).getByRole("link")).toHaveText(["Diagram", "Nav", "the live site"]);
});

test("the tokens and the live site say what uses them in words too", async ({ page }) => {
  await page.goto(`${HOME}tokens/`);
  await expect(page.getByRole("list", { name: "What uses corners" }).getByRole("link")).toHaveText(["Lights", "WorkItem"]);
  await page.goto(HOME);
  const used = page.getByRole("list", { name: "On the live site" }).getByRole("link");
  await expect(used.first()).toHaveText("Cursor");
  await expect(page.locator("main")).toContainText(/deploy \d+/);
  await expect(page.locator("main")).toContainText(/one each: React\b.* and Astro\b.*, built by hand; Vue\b.*, Svelte\b.* and Angular\b.*, compiled/);
});

test("a token's page gives its value at every width, and in the dark", async ({ page }) => {
  await page.goto(`${HOME}tokens/`);
  const row = (name: string) => page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: `--${name}`, exact: true }) });
  await expect(row("term-radius")).toContainText("0px");
  await expect(row("term-radius")).toContainText("from 768px 10px");
  await expect(row("gutter-start")).toContainText("from 768px 16px, from 1280px 48px, from 1440px 84px");
  await expect(row("color-paper")).toContainText("in the dark #181818");
  await expect(row("action-on-dark")).toHaveCount(1);
});

test("a motion token says what it means, and what it is with motion turned down", async ({ page }) => {
  await page.goto(`${HOME}tokens/`);
  const row = (name: string) => page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: `--${name}`, exact: true }) });
  await expect(row("motion-kick")).toContainText("140ms, with motion turned down 0ms");
  await expect(row("motion-kick")).toContainText("What was pressed gives way a little, and comes back.");
  await expect(row("motion-message")).toContainText("2600ms");
  await expect(row("motion-message")).not.toContainText("turned down");
  // On a small phone too its name stays in one line, and nothing runs off the side.
  await page.setViewportSize({ width: 320, height: 640 });
  const name = page.getByRole("rowheader", { name: "--motion-message", exact: true });
  expect(await name.evaluate((th) => { const text = document.createRange(); text.selectNodeContents(th); return text.getClientRects().length; })).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("what the keyboard comes to is never under the bar", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(HOME);
  await page.getByRole("contentinfo").getByRole("link").first().focus();
  const hidden: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press(browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab");
    const under = () =>
      page.evaluate(() => {
        const at = document.activeElement!;
        const by = document.querySelector("header")!.getBoundingClientRect().bottom - at.getBoundingClientRect().top;
        return !at.closest("header") && by > 0 ? `${at.textContent} by ${by}px, ${scrollY}px down` : null;
      });
    // Where the page has come to rest: a slow machine can be asked while it still scrolls.
    if (!(await under())) continue;
    await page.waitForTimeout(500);
    const still = await under();
    if (still) hidden.push(still);
  }
  expect(hidden).toEqual([]);
});

test("no link on the site leads nowhere", async ({ page, request }) => {
  const seen = new Set<string>();
  const todo = [HOME];
  const bad: string[] = [];
  for (const at of todo) {
    const answer = await request.get(at);
    if (!answer.ok()) bad.push(`${answer.status()} ${at}`);
    if (at.includes("/storybook/")) continue;
    await page.setContent((await answer.text()).replaceAll(/<script[\s\S]*?<\/script>/g, ""));
    const found = await page.locator("a[href]").evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    for (const href of found) {
      const path = href.split("#")[0];
      if (/^https:/.test(href) || path === "" || seen.has(path)) continue;
      if (!path.startsWith(HOME)) bad.push(`${at} → ${href}`);
      seen.add(path);
      todo.push(path);
    }
  }
  expect(bad).toEqual([]);
  // The map, the tokens, and a page for each part in each framework that has it.
  expect([...seen].filter((x) => !x.includes("/storybook/")).length).toBeGreaterThanOrEqual(135);
});

test("a story linked from a part's page is one its Storybook has", async ({ page, request }) => {
  for (const at of ["status-line/", "status-line/react/", "status-line/vue/", "text-field/svelte/", "text-field/angular/", "word-portrait/", "window/react/"]) {
    await page.goto(`${HOME}${at}`);
    const url = new URL((await page.getByRole("list", { name: "This page" }).getByRole("link", { name: "storybook" }).getAttribute("href"))!, page.url());
    const { entries } = await (await request.get(`${url.pathname}index.json`)).json();
    expect(Object.keys(entries), at).toContain(url.searchParams.get("path")!.replace("/docs/", ""));
  }
});

test("on a phone the map is lists, with no lines, and nothing runs off the side", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  for (const path of ["", "nav/", "word-portrait/", "tokens/"]) {
    await page.goto(`${HOME}${path}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(375);
  }
  await page.goto(`${HOME}question-picker/`);
  const [title, links] = await Promise.all(["path-title", "nav-links"].map((part) => page.locator(`header [data-part="${part}"]`).boundingBox()));
  expect(title === null || title.x + title.width <= links!.x, "the title keeps clear of the sections").toBe(true);
  await page.goto(HOME);
  await expect(map(page).locator("svg")).toBeHidden();
  const small = await map(page).locator("a[data-id]").evaluateAll((all) => all.filter((a) => a.getBoundingClientRect().height < 24).length);
  expect(small).toBe(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: wide });
  test("the map still lights and leads on", async ({ page }) => {
    await page.goto(HOME);
    await item(page, "lights").hover();
    await expect(item(page, "nav").locator("[data-part='chip']")).toHaveCSS("border-top-color", "rgb(29, 115, 116)");
    await item(page, "lights").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lights");
  });
});

test("the moon turns every page, and the choice stays", async ({ page }) => {
  await page.goto(HOME);
  await page.getByRole("switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto(`${HOME}glyph/`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

for (const theme of ["light", "dark"]) {
  test(`axe finds nothing on the map, a part's page or the tokens, ${theme}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme);
    for (const path of ["", "diagram/", "tokens/"]) {
      await page.goto(`${HOME}${path}`);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
    }
  });
}
