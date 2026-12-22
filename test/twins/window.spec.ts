// A window on a page, in both frameworks: its lights, its bar, its edges, the keyboard and the focus, and a phone.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const pages = [
  ["React", "http://localhost:4402/?probe=windows"],
  ["Astro", "http://localhost:4403/windows/"],
] as const;

const one = (page: Page) => page.locator("[data-one]");
const two = (page: Page) => page.locator("[data-two]");
const light = (win: Locator, name: string) => win.locator(`[data-light="${name}"]`);
const bar = (win: Locator) => win.locator('[data-part="window-bar"]');
const body = (win: Locator) => win.locator('[data-part="window-body"]');
const box = async (l: Locator) => (await l.boundingBox())!;

/** Presses the middle of `l` and moves by `x`, `y`, leaving the button down. */
async function pull(page: Page, l: Locator, x: number, y: number) {
  const b = await box(l);
  const at = [b.x + b.width / 2, b.y + b.height / 2] as const;
  await page.mouse.move(...at);
  await page.mouse.down();
  await page.mouse.move(at[0] + x, at[1] + y, { steps: 5 });
}

for (const [framework, url] of pages) {
  test.describe(framework, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      // Its script has it: a phone's start is settled.
      await expect(page.locator("[data-start]")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
    });

    test("its lights are three buttons, 24px each, named for what they do now", async ({ page }) => {
      const win = one(page);
      await expect(win.getByRole("button")).toHaveCount(3);
      for (const name of ["Close", "Minimise", "Full screen"]) {
        const b = await box(win.getByRole("button", { name, exact: true }));
        expect([b.width, b.height], name).toEqual([24, 24]);
      }
      await light(win, "minimise").click();
      await expect(light(win, "minimise")).toHaveAccessibleName("Unfold");
      await light(win, "zoom").click();
      await expect(light(win, "zoom")).toHaveAccessibleName("Exit full screen");
    });

    test("it drags by its bar, and no part of it leaves the screen", async ({ page }) => {
      const win = one(page);
      const before = await box(win);
      await pull(page, bar(win), 120, -90);
      await expect(win).toHaveAttribute("data-moving", "");
      await page.mouse.up();
      await expect(win).not.toHaveAttribute("data-moving");
      const moved = await box(win);
      expect([Math.round(moved.x - before.x), Math.round(moved.y - before.y)]).toEqual([120, -90]);
      await pull(page, bar(win), -2000, -2000);
      await page.mouse.up();
      expect(await box(win)).toMatchObject({ x: 0, y: 0 });
    });

    test("a press on a light doesn't drag it", async ({ page }) => {
      await pull(page, light(one(page), "zoom"), 60, -60);
      await expect(one(page)).not.toHaveAttribute("data-moving");
      await page.mouse.up();
    });

    for (const type of ["pointercancel", "lostpointercapture"]) {
      test(`a drag the system ends with ${type} ends there: the window doesn't follow the pointer after it`, async ({ page }) => {
        const win = one(page);
        await pull(page, bar(win), 40, -40);
        const stood = await box(win);
        await bar(win).evaluate((el, type) => {
          // The mouse is pointer 1 in both engines.
          el.dispatchEvent(new PointerEvent(type, { pointerId: 1, bubbles: true }));
        }, type);
        await expect(win).not.toHaveAttribute("data-moving");
        await page.mouse.move(500, 200, { steps: 3 });
        expect(await box(win)).toEqual(stood);
        await page.mouse.up();
      });
    }

    test("it resizes from a corner to whole cells, the opposite corner where it was", async ({ page }) => {
      const win = one(page);
      const before = await box(win);
      const cell = (await box(win.locator('[data-part="window-cell"]'))).width / 10;
      await pull(page, win.locator('[data-grip="ne"]'), -100, 40);
      await page.mouse.up();
      const after = await box(win);
      expect(after.x).toBeCloseTo(before.x, 0);
      expect(after.y + after.height).toBeCloseTo(before.y + before.height, 0);
      expect(after.width).toBeLessThan(before.width);
      const cols = (after.width - 28) / cell;
      expect(Math.abs(cols - Math.round(cols))).toBeLessThan(0.05);
      expect(((await box(body(win))).height - 20) % 18).toBeCloseTo(0, 1);
    });

    test("folding rolls it up under its bar, and it opens again from halfway", async ({ page }) => {
      const win = one(page);
      const stood = await box(win);
      await light(win, "minimise").click();
      await expect(win).toHaveAttribute("data-mode", "folded");
      await expect.poll(async () => (await box(win)).height).toBe(32);
      expect((await box(win)).y).toBeCloseTo(stood.y, 0);
      await expect(win.getByRole("textbox", { includeHidden: true })).toBeHidden();
      await light(win, "minimise").click();
      await light(win, "minimise").click();
      await light(win, "minimise").click();
      await expect(win).toHaveAttribute("data-mode", "open");
      await expect.poll(async () => (await box(win)).height).toBeCloseTo(stood.height, 0);
      await expect(win).not.toHaveAttribute("data-anim");
    });

    test("full screen covers the page, which keeps still, and Esc puts it back where it was", async ({ page }) => {
      const win = one(page);
      await pull(page, bar(win), 30, -30);
      await page.mouse.up();
      const stood = await box(win);
      await bar(win).dblclick({ position: { x: 240, y: 6 } });
      await expect(win).toHaveAttribute("data-mode", "zoomed");
      expect(await box(win)).toEqual({ x: 16, y: 16, width: 800 - 32, height: 600 - 32 });
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("hidden");
      await expect(win.getByRole("textbox")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(win).toHaveAttribute("data-mode", "open");
      expect(await box(win)).toEqual(stood);
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
    });

    test("Esc that something in it has taken leaves it full screen", async ({ page }) => {
      const win = one(page);
      await light(win, "zoom").click();
      await win.getByRole("textbox").evaluate((el) => el.addEventListener("keydown", (e) => e.preventDefault()));
      await page.keyboard.press("Escape");
      await expect(win).toHaveAttribute("data-mode", "zoomed");
    });

    test("it closes into its tab and opens from it, the focus following", async ({ page }) => {
      const win = one(page);
      const tab = page.getByRole("button", { name: "Open Notes" });
      await expect(tab).toBeHidden();
      await light(win, "close").focus();
      await page.keyboard.press("Enter");
      await expect(win).toBeHidden();
      await expect(tab).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(win).toBeVisible();
      await expect(tab).toBeHidden();
      await expect(win.getByRole("textbox")).toBeFocused();
    });

    test("one with nothing to type in takes the focus on its first light", async ({ page }) => {
      const win = two(page);
      await light(win, "close").click();
      await page.getByRole("button", { name: "Open Plans" }).click();
      await expect(light(win, "close")).toBeFocused();
    });

    test("a smaller screen brings it back onto it", async ({ page }) => {
      const win = one(page);
      await pull(page, bar(win), 2000, 2000);
      await page.mouse.up();
      await page.setViewportSize({ width: 780, height: 480 });
      await expect
        .poll(async () => {
          const b = await box(win);
          return b.x >= 0 && b.y >= 0 && b.x + b.width <= 780 && b.y + b.height <= 480;
        })
        .toBe(true);
    });

    test("it moves nobody's focus as the page loads", async ({ page }) => {
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
    });

    test("no accessibility findings, open and closed", async ({ page }) => {
      const parts = '[data-part="window"], [data-part="window-tab"]';
      const check = async () => (await new AxeBuilder({ page }).include(parts).analyze()).violations.map((v) => v.id);
      expect(await check()).toEqual([]);
      await light(one(page), "close").click();
      expect(await check()).toEqual([]);
    });

    test("one made wider than the screen it is then on stays whole on it", async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 700 });
      const win = one(page);
      await pull(page, win.locator('[data-grip="e"]'), 900, 0);
      await page.mouse.up();
      expect((await box(win)).width).toBeGreaterThan(800);
      await page.setViewportSize({ width: 800, height: 700 });
      await expect.poll(async () => { const b = await box(win); return b.x >= 0 && b.x + b.width <= 800; }).toBe(true);
    });

    test("folded from full screen and opened again, it is back where it was", async ({ page }) => {
      const win = one(page);
      const before = await box(win);
      await light(win, "zoom").click();
      await light(win, "minimise").click();
      await light(win, "minimise").click();
      await expect.poll(() => box(win)).toEqual(before);
    });

    test("the Esc that ends an input method's words leaves full screen as it is", async ({ page }) => {
      await light(one(page), "zoom").click();
      await page.evaluate(() => {
        for (const init of [{ isComposing: true, keyCode: 27 }, { isComposing: false, keyCode: 229 }])
          document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init }));
      });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
      await expect(one(page)).toHaveAttribute("data-mode", "zoomed");
    });

    test.describe("on a phone", () => {
      test.use({ viewport: { width: 375, height: 700 } });

      test("dragged up and then filled, it moves up to keep its last line on the screen", async ({ page }) => {
        const win = one(page);
        await pull(page, bar(win), 0, -40);
        await page.mouse.up();
        await body(win).evaluate((b) => {
          for (let i = 0; i < 12; i++) b.append(Object.assign(document.createElement("p"), { textContent: `line ${i}` }));
        });
        await expect.poll(async () => { const b = await box(win); return b.y + b.height; }).toBeLessThanOrEqual(700);
      });

      test("it is as wide as the screen, drags only up and down, and has no grips", async ({ page }) => {
        const win = one(page);
        const before = await box(win);
        expect([before.x, before.width]).toEqual([12, 375 - 24]);
        await pull(page, bar(win), 50, -100);
        await page.mouse.up();
        const moved = await box(win);
        expect([moved.x, Math.round(moved.y - before.y)]).toEqual([12, -100]);
        await expect(win.locator('[data-grip="se"]')).toBeHidden();
      });

      test("one that starts in its tab is there closed, and the focus stays where it was", async ({ page }) => {
        await expect(two(page)).toBeHidden();
        await expect(page.getByRole("button", { name: "Open Plans" })).toBeVisible();
        expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
      });

      test("full screen reaches every edge", async ({ page }) => {
        await light(one(page), "zoom").click();
        expect(await box(one(page))).toEqual({ x: 0, y: 0, width: 375, height: 700 });
      });
    });
  });
}

test("Astro: the page is told each change", async ({ page }) => {
  await page.goto("http://localhost:4403/windows/");
  await light(one(page), "minimise").click();
  await expect(page.locator("html")).toHaveAttribute("data-heard", "folded");
});

test("Astro: a window the client router brings in works, and one it takes away lets the page scroll", async ({ page }) => {
  await page.goto("http://localhost:4403/router/one/");
  await light(page.locator('[data-part="window"]'), "zoom").click();
  await page.evaluate(() => (document.querySelector('a[href="/router/two/"]') as HTMLElement).click());
  await expect(page).toHaveURL(/two/);
  const win = page.locator('[data-part="window"]');
  await expect(win).toHaveAttribute("data-mode", "open");
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  await light(win, "close").click();
  await expect(page.getByRole("button", { name: "Open Two" })).toBeFocused();
});

test("Astro: a page can say where its window may sit", async ({ page }) => {
  await page.goto("http://localhost:4403/windows/?desk");
  await expect(page.locator("html")).toHaveAttribute("data-desk", "");
  await pull(page, bar(one(page)), -2000, -2000);
  await page.mouse.up();
  expect(await box(one(page))).toMatchObject({ x: 0, y: 100 });
});

test("React: a caller's ref is given the window", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=windows");
  await expect(one(page)).toHaveAttribute("data-held", "");
});
