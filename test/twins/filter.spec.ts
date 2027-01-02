// A filter keeps to one word at a time, tells the page, and folds: scrolled past, its words become one line under what is
// fixed above it, the page under it never moves, and a word chosen there brings the page to the first of what is left.
// The same in React, where the page keeps the word, and in Astro, where the filter tells it (tds:filter).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const pages = { React: "http://localhost:4402/?probe=filter", Astro: "http://localhost:4403/filter/" };

/** The bar fixed at the top of both pages, and the folded line under it. */
const BAR = 44;
const LINE = 33;

const filter = (page: Page) => page.locator("[data-part='filter']");
const menu = (page: Page) => page.locator("[data-part='filter-menu']");
const word = (page: Page, name: string) => page.locator("[data-part='filter-words']").getByRole("button", { name, exact: true });
const pressed = (page: Page) => page.locator("[data-part='filter-word'][aria-pressed='true']").allTextContents();
const heard = (page: Page) => page.locator("[data-heard]").evaluate((e) => e.textContent ?? "");
const list = (page: Page) => page.locator("[data-list]").evaluate((e) => Math.round(e.getBoundingClientRect().top + window.scrollY));
const to = (page: Page, top: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), top);
const folded = (page: Page) => filter(page).getAttribute("data-folded");

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(filter(page)).toHaveAttribute("data-folded", "false");
  await page.evaluate(() => document.fonts.ready);
}

for (const [framework, url] of Object.entries(pages)) {
  test.describe(framework, () => {
    test.use({ viewport: { width: 1200, height: 700 } });

    test("one word at a time, and the same word again brings all back", async ({ page }) => {
      await open(page, url);
      expect(await pressed(page)).toEqual(["all"]);
      await word(page, "product").click();
      await expect.poll(() => pressed(page)).toEqual(["product"]);
      await word(page, "Figma").click();
      await expect.poll(() => pressed(page)).toEqual(["Figma"]);
      await word(page, "Figma").click();
      await expect.poll(() => pressed(page)).toEqual(["all"]);
      await word(page, "product").click();
      await word(page, "all").click();
      await expect.poll(() => pressed(page)).toEqual(["all"]);
      expect(await heard(page)).toBe("product,figma,,product,");
    });

    test("the word chosen says how many it leaves, and the first word how many there are in all", async ({ page }) => {
      await open(page, url);
      const counted = () =>
        page.locator("[data-part='filter-word']").evaluateAll((all) =>
          all.flatMap((e) => {
            const { content } = getComputedStyle(e, "::after");
            return content === "none" || content === "normal" ? [] : [`${e.textContent} ${content.match(/\d+/)?.[0]}`];
          }),
        );
      const told = () => page.locator("[data-part='filter-chosen']").evaluate((e) => `${e.textContent} ${(e as HTMLElement).dataset.count}`);
      expect(await counted()).toEqual(["all 12"]);
      expect(await told()).toBe("all 12");
      await word(page, "product").click();
      await expect.poll(counted).toEqual(["all 12", "product 5"]);
      expect(await told()).toBe("product 5");
      await word(page, "Figma").click();
      await expect.poll(counted).toEqual(["all 12", "Figma 3"]);
      await word(page, "Figma").click();
      await expect.poll(counted).toEqual(["all 12"]);
      expect(await told()).toBe("all 12");
    });

    test("a word doesn't move as it is pressed: its number comes after it", async ({ page }) => {
      await open(page, url);
      const left = (name: string) => word(page, name).evaluate((e) => e.getBoundingClientRect().left);
      for (const name of ["product", "Figma"]) {
        const before = await left(name);
        await word(page, name).click();
        await expect(word(page, name)).toHaveAttribute("aria-pressed", "true");
        expect(await left(name)).toBe(before);
      }
    });

    test("only the word chosen wears its colour", async ({ page }) => {
      await open(page, url);
      const colour = (name: string) => word(page, name).evaluate((e) => getComputedStyle(e).color);
      const [own, grey] = [await colour("product"), await colour("Figma")];
      expect(own).not.toBe(grey);
      await word(page, "award").click();
      await page.mouse.move(0, 0);
      await expect.poll(() => colour("product")).toBe(grey);
      expect(await colour("award")).not.toBe(grey);
      expect(await colour("all")).toBe(grey);
      await word(page, "product").hover();
      await expect.poll(() => colour("product")).toBe(await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--color-action)";
        const { color } = getComputedStyle(probe);
        probe.remove();
        return color;
      }));
    });

    test("axe finds nothing in it, in lines, folded or brought down", async ({ page }) => {
      await open(page, url);
      const faults = async () => (await new AxeBuilder({ page }).include("[data-part='filter']").analyze()).violations.map((v) => v.id);
      expect(await faults()).toEqual([]);
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      expect(await faults()).toEqual([]);
      await menu(page).click();
      await expect(word(page, "product")).toBeVisible();
      expect(await faults()).toEqual([]);
    });

    for (const [width, room] of [[1200, "lines"], [375, "one line"]] as const) {
      test.describe(`with room for ${room}`, () => {
        test.use({ viewport: { width, height: 700 } });

        test("it folds under the bar, by a slow scroll or a jump, and the page doesn't move", async ({ page }) => {
          await open(page, url);
          const at = await list(page);
          for (let y = 0; y <= 320; y += 8) {
            await to(page, y);
            expect(await list(page), `scrolled ${y}`).toBe(at);
          }
          await expect.poll(() => folded(page)).toBe("true");
          await expect(menu(page)).toBeVisible();
          const line = await filter(page).evaluate((e) => e.getBoundingClientRect().bottom);
          expect(Math.round(line)).toBe(BAR + LINE);
          await to(page, 0);
          await expect.poll(() => folded(page)).toBe("false");
          await to(page, 100_000);
          await expect.poll(() => folded(page)).toBe("true");
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        });

        test("its button brings the words down, and a press outside or Escape takes them up", async ({ page }) => {
          await open(page, url);
          await to(page, 900);
          await expect.poll(() => folded(page)).toBe("true");
          await expect(word(page, "product")).toBeHidden();
          // By the keyboard: Safari gives a button pressed with the pointer no focus.
          await menu(page).focus();
          await page.keyboard.press("Enter");
          await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
          await expect(word(page, "product")).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(word(page, "product")).toBeHidden();
          await expect(menu(page)).toBeFocused();
          await menu(page).click();
          await expect(word(page, "product")).toBeVisible();
          await page.mouse.click(width / 2, 690);
          await expect(word(page, "product")).toBeHidden();
          await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
        });

        test("a word chosen in the folded line starts at the first of what is left", async ({ page }) => {
          await open(page, url);
          await to(page, 1200);
          await expect.poll(() => folded(page)).toBe("true");
          await menu(page).click();
          await word(page, "award").click();
          await expect(page.locator("[data-part='filter-chosen']")).toHaveText("award");
          await expect.poll(async () => (await list(page)) - (await page.evaluate(() => window.scrollY)) - BAR - LINE).toBeLessThanOrEqual(24);
          expect((await list(page)) - (await page.evaluate(() => window.scrollY))).toBeGreaterThanOrEqual(BAR + LINE);
          expect(await folded(page)).toBe("true");
          await expect(word(page, "product")).toBeHidden();
        });
      });
    }

    test.describe("with room for one line", () => {
      test.use({ viewport: { width: 375, height: 700 } });

      test("the one line stands from the start, and its words are as tall as a thumb needs", async ({ page }) => {
        await open(page, url);
        await expect(word(page, "product")).toBeHidden();
        await menu(page).click();
        await expect(word(page, "product")).toBeVisible();
        expect((await word(page, "product").boundingBox())!.height).toBeGreaterThanOrEqual(40);
        await word(page, "product").click();
        await expect(word(page, "product")).toBeHidden();
        await expect(page.locator("[data-part='filter-chosen']")).toHaveText("product");
      });

      // A word that leaves only a few makes the page shorter, and the line moves with it: a menu brought down just then went up again by itself.
      test("its words stay down while the page moves under them, until one is chosen", async ({ page }) => {
        await open(page, url);
        await to(page, 900);
        await expect.poll(() => folded(page)).toBe("true");
        await menu(page).click();
        await to(page, 0);
        await expect.poll(() => folded(page)).toBe("false");
        await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
        await expect(word(page, "product")).toBeVisible();
        await to(page, 900);
        await expect.poll(() => folded(page)).toBe("true");
        await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
        await to(page, 0);
        await word(page, "product").click();
        await expect(page.locator("[data-part='filter-chosen']")).toHaveText("product");
        await expect(word(page, "product")).toBeHidden();
        await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
      });
    });

    test("with room for its lines, words brought down go up as the lines come back", async ({ page }) => {
      await open(page, url);
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      await menu(page).click();
      await expect(word(page, "product")).toBeVisible();
      await to(page, 0);
      await expect.poll(() => folded(page)).toBe("false");
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
      await expect(word(page, "product")).toBeHidden();
    });

    test("in a box of its own that scrolls, it folds at the top of the box", async ({ page }) => {
      await open(page, url);
      const box = filter(page).locator("..");
      await box.evaluate((e) => (e.style.cssText += "; height: 400px; overflow: auto; margin-top: 200px; padding-inline: 20px; --filter-top: 0px"));
      await box.evaluate((e) => e.scrollTo({ top: 900, behavior: "instant" }));
      await expect.poll(() => folded(page)).toBe("true");
      // What sticks in a box sticks inside its padding.
      const from = await box.evaluate((e) => e.getBoundingClientRect().top + parseFloat(getComputedStyle(e).paddingTop));
      expect(Math.round(await filter(page).evaluate((e) => e.getBoundingClientRect().bottom))).toBe(from + LINE);
      await menu(page).click();
      await word(page, "award").click();
      // The box goes to the first of what is left, and the window stays where it is.
      await expect.poll(() => page.locator("[data-list]").evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeGreaterThanOrEqual(from + LINE);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await box.evaluate((e) => e.scrollTo({ top: 0, behavior: "instant" }));
      await expect.poll(() => folded(page)).toBe("false");
    });

    test("its words grown taller, as by a font that comes late, the page still doesn't move as it folds", async ({ page }) => {
      await open(page, url);
      await page.addStyleTag({ content: "[data-part='filter-line'] { padding-block: 12px !important }" });
      await expect.poll(() => filter(page).evaluate((e) => parseFloat(getComputedStyle(e).getPropertyValue("--filter-room")))).toBeGreaterThan(100);
      const at = await list(page);
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      expect(await list(page)).toBe(at);
    });

    test("the keyboard keeps its place: on the button as the words fold, and the words go up once it leaves them", async ({ page }) => {
      await open(page, url);
      await word(page, "product").focus();
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      await expect(menu(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(word(page, "Figma")).toBeVisible();
      await word(page, "Figma").focus();
      await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
      await page.evaluate(() => {
        const next = document.body.appendChild(document.createElement("button"));
        next.style.cssText = "position: fixed; bottom: 0";
        next.focus({ preventScroll: true });
      });
      await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
      await expect(word(page, "Figma")).toBeHidden();
      // And from the button to the word chosen, as the words come back.
      await menu(page).focus();
      await to(page, 0);
      await expect.poll(() => folded(page)).toBe("false");
      await expect(word(page, "all")).toBeFocused();
    });

    for (const width of [1200, 375])
      test(`what stands at the other end of its line is outside its words: a press there, or the focus, takes them up, ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        await open(page, url);
        // As a switch between list and cards stands there.
        await page.locator("[data-part='filter-end']").evaluate((end) => {
          const cards = end.appendChild(document.createElement("button"));
          cards.textContent = "cards";
          cards.onclick = () => (cards.dataset.pressed = "");
        });
        const cards = page.getByRole("button", { name: "cards" });
        await to(page, 900);
        await expect.poll(() => folded(page)).toBe("true");
        await menu(page).click();
        await expect(word(page, "product")).toBeVisible();
        await cards.click();
        await expect(cards).toHaveAttribute("data-pressed", "");
        await expect(word(page, "product")).toBeHidden();
        await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
        await menu(page).focus();
        await page.keyboard.press("Enter");
        await expect(word(page, "product")).toBeVisible();
        await cards.focus();
        await expect(word(page, "product")).toBeHidden();
      });

    for (const width of [1200, 375])
      test(`a press on the empty part of its folded line doesn't reach the page under it, ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        await open(page, url);
        const list = page.locator("[data-list]");
        await list.evaluate((list: HTMLElement) => list.addEventListener("click", () => (list.dataset.pressed = "")));
        await to(page, 900);
        await expect.poll(() => folded(page)).toBe("true");
        const line = (await menu(page).boundingBox())!;
        const empty = () => page.mouse.click(line.x + line.width + 60, line.y + line.height / 2);
        await empty();
        await expect(list).not.toHaveAttribute("data-pressed");
        // With its words down it is outside them, as the rest of the page is.
        await menu(page).click();
        await expect(word(page, "product")).toBeVisible();
        await empty();
        await expect(word(page, "product")).toBeHidden();
        await expect(list).not.toHaveAttribute("data-pressed");
        // Right under the line the page is pressed as ever.
        await page.mouse.click(line.x + 60, line.y + line.height + 12);
        await expect(list).toHaveAttribute("data-pressed", "");
      });

    test("the focus isn't left on words that are going up: back on them at once, it goes to the button", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 700 });
      // With less motion they are gone at once, and can't take it.
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await open(page, url);
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      await menu(page).click();
      await expect(word(page, "product")).toBeVisible();
      // In one go, as a fast Tab and Shift+Tab: out of the last word to what stands beside the words, and back.
      await page.evaluate(() => {
        const last = [...document.querySelectorAll<HTMLElement>("[data-part='filter-word']")].at(-1)!;
        const beside = document.querySelector("[data-part='filter-end']")!.appendChild(document.createElement("button"));
        for (const each of [last, beside, last]) each.focus({ preventScroll: true });
      });
      await expect(menu(page)).toBeFocused();
      await expect(word(page, "product")).toBeHidden();
      await expect(menu(page)).toBeFocused();
    });

    test("brought down on a narrow screen, the words aren't still down after the screen has room for them", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 700 });
      await open(page, url);
      await menu(page).click();
      await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
      await page.setViewportSize({ width: 1200, height: 700 });
      await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
      await page.setViewportSize({ width: 375, height: 700 });
      await expect(word(page, "product")).toBeHidden();
    });

    test("read from right to left, it reaches past the edges it is told to", async ({ page }) => {
      await open(page, url);
      await page.evaluate(() => (document.documentElement.dir = "rtl"));
      await filter(page).locator("..").evaluate((e) => (e.style.cssText += "; padding-inline: 40px 8px; --filter-reach-start: 40px; --filter-reach-end: 8px"));
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      const [line, words] = await Promise.all([filter(page), page.locator("[data-part='filter-words']")].map((l) => l.evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect)));
      expect([Math.round(words!.right - line!.right), Math.round(line!.left - words!.left)]).toEqual([40, 8]);
    });

    test("on the narrowest phone, a long word goes on to a second line", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await open(page, url);
      // One word of twenty-eight letters, beside the longest of the others.
      await page.locator("[data-part='filter-word']", { hasText: "development" }).evaluate((e) => (e.firstChild!.textContent = "antidisestablishmentarianism"));
      await menu(page).click();
      const long = page.locator("[data-part='filter-words']").getByRole("button", { name: /^antidis/ });
      await expect(long).toBeVisible();
      expect(await long.evaluate((e) => e.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
      expect((await long.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    });

    test("resized while folded, it keeps the room it has there", async ({ page }) => {
      await open(page, url);
      await to(page, 900);
      await expect.poll(() => folded(page)).toBe("true");
      await page.setViewportSize({ width: 375, height: 700 });
      await expect.poll(() => filter(page).evaluate((e) => e.getBoundingClientRect().height)).toBe(32);
      const at = await list(page);
      await to(page, 0);
      await expect.poll(() => folded(page)).toBe("false");
      expect(await list(page)).toBe(at);
    });
  });
}

test("Astro: words that can't be pressed aren't drawn in a page without scripts, nor on paper", async ({ browser }) => {
  const still = await browser.newPage({ javaScriptEnabled: false });
  await still.goto(pages.Astro);
  await expect(filter(still)).toBeHidden();
  await still.close();
  const printed = await browser.newPage();
  await printed.goto(pages.Astro);
  await expect(filter(printed)).toBeVisible();
  await printed.emulateMedia({ media: "print" });
  await expect(filter(printed)).toBeHidden();
  await printed.close();
});

test("Astro: on a site with its client router, a filter that leaves lets go of the page", async ({ page }) => {
  await page.addInitScript(() => {
    const held = new Map<string, number>();
    const { addEventListener, removeEventListener } = Document.prototype;
    const count = (type: string, by: number) => held.set(type, (held.get(type) ?? 0) + by);
    document.addEventListener = (type: string, ...rest: [EventListener]) => (count(type, 1), addEventListener.call(document, type, ...rest));
    document.removeEventListener = (type: string, ...rest: [EventListener]) => (count(type, -1), removeEventListener.call(document, type, ...rest));
    Object.assign(window, { held: () => ["scroll", "keydown", "pointerdown"].map((type) => held.get(type) ?? 0) });
  });
  await open(page, pages.Astro);
  const held = () => page.evaluate(() => (window as unknown as { held: () => number[] }).held());
  const first = await held();
  // What the router does between two pages: it tells, swaps what is drawn, and tells again.
  for (let i = 0; i < 3; i++)
    await page.evaluate(() => {
      document.dispatchEvent(new Event("astro:before-swap"));
      const old = document.querySelector("[data-part='filter']")!;
      old.replaceWith(old.cloneNode(true));
      document.dispatchEvent(new Event("astro:page-load"));
    });
  await expect(filter(page)).toHaveAttribute("data-folded", "false");
  expect(await held()).toEqual(first);
});

test("Astro: a second attach keeps the first, and detached it is as it was drawn", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await open(page, pages.Astro);
  await page.evaluate(() => (window as unknown as { again: () => void }).again());
  await word(page, "product").click();
  expect(await heard(page)).toBe("product");
  await page.evaluate(() => (window as unknown as { detach: () => void }).detach());
  await word(page, "award").click();
  expect(await heard(page)).toBe("product");
  expect(await folded(page)).toBeNull();
});
