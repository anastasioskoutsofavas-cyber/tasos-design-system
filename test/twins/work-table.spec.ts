// A work table's cards differ in size and leave no gap at any width; its rows are in groups, each under its name; and
// narrowed, each piece glides to its new place, unless the visitor asks for less motion. The same in React and Astro.
import { tokens } from "@tasos/tokens";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

const live = { React: "http://localhost:4402/?probe=work-table", Astro: "http://localhost:4403/work-table/" };
const cards = (page: Page) => page.locator("[data-part='work-item']").filter({ visible: true });
const boxes = (page: Page) =>
  cards(page).evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }),
  );

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: as rows, its groups are lists of their own, each under its name`, async ({ page }) => {
    await page.goto(url("work-table/rows"));
    await expect(page.getByRole("heading", { level: 3 })).toHaveText(["own work", "studio"]);
    await expect(page.getByRole("list", { name: "own work" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.getByRole("list", { name: "studio" }).getByRole("listitem")).toHaveCount(6);
    await expect(page.locator("[data-part='work-item-number']")).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    await page.goto(url("work-table/rows-narrowed"));
    await expect(page.locator("[data-part='work-item-number']")).toHaveText(["3", "6", "7", "9"]);
  });
}

for (const [framework, url] of Object.entries(live)) {
  for (const { minWidth, columns } of tokens.cards) {
    test(`${framework}: ${columns} columns from ${minWidth}px, with no gap and a straight foot`, async ({ page }) => {
      await page.setViewportSize({ width: Math.max(minWidth, 320), height: 900 });
      await page.goto(url);
      await expect(cards(page).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const all = await boxes(page);
      const gap = 8;
      const [left, top] = [Math.min(...all.map((b) => b.left)), Math.min(...all.map((b) => b.top))];
      const [right, bottom] = [Math.max(...all.map((b) => b.right)), Math.max(...all.map((b) => b.bottom))];
      const column = (right - left + gap) / columns;
      for (const b of all) expect(Math.abs((b.left - left) / column - Math.round((b.left - left) / column))).toBeLessThan(0.02);
      expect(await page.locator("[data-part='work-table-cards']").evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length)).toBe(columns);
      // Every card with the gap beside and under it, added up, is the whole table: nothing empty, nothing twice, a straight foot.
      const covered = all.reduce((sum, b) => sum + (b.right - b.left + gap) * (b.bottom - b.top + gap), 0);
      const whole = (right - left + gap) * (bottom - top + gap);
      expect(Math.abs(covered - whole) / whole).toBeLessThan(0.002);
      // The names all stand as far down their cards, whatever the size of the letters over them.
      const names = await cards(page).evaluateAll((items) =>
        items.map((e) => Math.round((e.querySelector("[data-part='work-item-name']")!.getBoundingClientRect().top - e.getBoundingClientRect().top) * 2) / 2),
      );
      expect(new Set(names).size).toBe(1);
      const sizes = new Set(await page.locator("[data-part='work-item-symbol']").evaluateAll((s) => s.map((e) => getComputedStyle(e).fontSize)));
      for (const size of sizes) expect(["28px", "24.5px", "21px", "17.5px"]).toContain(size);
      expect(sizes).toContain("28px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  test(`${framework}: narrowed, what is left closes up and keeps its numbers`, async ({ page }) => {
    await page.goto(url);
    await expect(cards(page)).toHaveCount(27);
    const before = await boxes(page);
    await page.getByRole("button", { name: "narrow" }).click();
    await expect(cards(page)).toHaveCount(12);
    await expect(page.locator("[data-part='work-item-number']").filter({ visible: true })).toHaveText(["3", "6", "7", "9", "12", "15", "16", "18", "21", "24", "25", "27"]);
    const after = await boxes(page);
    expect(after[0]!.top).toBeCloseTo(before[0]!.top, 0);
    expect(after[0]!.left).toBeCloseTo(before[0]!.left, 0);
    await page.getByRole("button", { name: "all" }).click();
    await expect(cards(page)).toHaveCount(27);
    expect(await boxes(page)).toEqual(before);
  });

  test(`${framework}: axe finds nothing in it, as cards or as rows`, async ({ page }) => {
    await page.goto(url);
    await expect(cards(page)).toHaveCount(27);
    const faults = async () => (await new AxeBuilder({ page }).include("[data-part='work-table']").analyze()).violations.map((v) => v.id);
    expect(await faults()).toEqual([]);
    await page.getByRole("button", { name: "view" }).click();
    await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
    expect(await faults()).toEqual([]);
  });

  test(`${framework}: as rows, a narrowed list shows no line over its first piece`, async ({ page }) => {
    await page.goto(url);
    await expect(cards(page)).toHaveCount(27);
    await page.getByRole("button", { name: "view" }).click();
    await page.getByRole("button", { name: "narrow" }).click();
    await expect(cards(page)).toHaveCount(12);
    for (const list of await page.locator("[data-part='work-list']").filter({ visible: true }).all()) {
      const first = list.locator("[data-part='work-item']").filter({ visible: true }).first();
      expect(await first.evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe("0px");
    }
  });

  test(`${framework}: nothing moves where the visitor asks for less motion`, async ({ page }) => {
    await page.goto(url);
    await expect(cards(page)).toHaveCount(27);
    expect(await page.evaluate(() => (document.querySelector<HTMLElement>("button[data-narrow]")!.click(), new Promise<number>((done) => requestAnimationFrame(() => done(document.getAnimations().length)))))).toBe(0);
  });

  test.describe(`${framework}, with motion`, () => {
    test.use({ reducedMotion: "no-preference" });

    test("each piece glides from where it was, and a change of view moves nothing", async ({ page }) => {
      await page.goto(url);
      await expect(cards(page)).toHaveCount(27);
      await page.evaluate(() => document.fonts.ready);
      const moving = (selector: string) =>
        page.evaluate(
          (selector) =>
            new Promise<number>((done) => {
              document.querySelector<HTMLElement>(selector)!.click();
              // Two frames: a change of size is told a frame after the change itself.
              requestAnimationFrame(() => requestAnimationFrame(() => done(document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.matches("[data-part='work-item']")).length)));
            }),
          selector,
        );
      expect(await moving("button[data-narrow]")).toBeGreaterThan(0);
      await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(await moving("button[data-view]")).toBe(0);
    });
  });
}

test("Astro: a group with nothing left is hidden with its name", async ({ page }) => {
  await page.goto(live.Astro);
  await expect(cards(page)).toHaveCount(27);
  await page.getByRole("button", { name: "view" }).click();
  expect(await page.evaluate(() => (window as unknown as { keep: (href: string) => number }).keep("#kiln"))).toBe(3);
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["studio 1", "studio 2", "studio 3"]);
  await expect(page.locator("[data-part='work-list']").filter({ visible: true })).toHaveCount(3);
});

test("React: a group's name that comes back is another group", async ({ page }) => {
  const said: string[] = [];
  page.on("console", (m) => m.type() === "error" && said.push(m.text()));
  await page.goto("http://localhost:4402/?probe=work-table-again");
  await expect(page.locator("[data-part='work-table-group']")).toHaveText(["own", "studio", "own", "own"]);
  await expect(page.locator("[data-part='work-list']")).toHaveCount(6);
  expect(said).toEqual([]);
});

test("Astro: on a site with its client router, a table that leaves stops watching", async ({ page }) => {
  await page.addInitScript(() => {
    let watching = 0;
    const { observe, disconnect } = ResizeObserver.prototype;
    const on = new WeakSet<ResizeObserver>();
    ResizeObserver.prototype.observe = function (...args) {
      if (!on.has(this)) watching++;
      on.add(this);
      observe.apply(this, args);
    };
    ResizeObserver.prototype.disconnect = function () {
      if (on.delete(this)) watching--;
      disconnect.call(this);
    };
    Object.assign(window, { watching: () => watching });
  });
  await page.goto(live.Astro);
  await expect(cards(page).first()).toBeVisible();
  const watching = () => page.evaluate(() => (window as unknown as { watching: () => number }).watching());
  const first = await watching();
  expect(first).toBeGreaterThan(0);
  for (let i = 0; i < 3; i++)
    await page.evaluate(() => {
      document.dispatchEvent(new Event("astro:before-swap"));
      const old = document.querySelector("[data-part='work-table']")!;
      old.replaceWith(old.cloneNode(true));
      document.dispatchEvent(new Event("astro:page-load"));
    });
  expect(await watching()).toBe(first);
});
