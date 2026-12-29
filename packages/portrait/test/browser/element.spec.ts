import { expect, test } from "@playwright/test";
import { frames, settled } from "./helpers.js";

const ENGINE = "/test/browser/pages/engine.html";
const ELEMENT = "/test/browser/pages/element.html";

test.describe("the <word-portrait> element", () => {
  test("draws the same pixels as the engine", async ({ page }) => {
    const engine = await settled(page, ENGINE);
    expect(await settled(page, ELEMENT)).toBe(engine);
  });

  test("reads its words from a JSON script", async ({ page }) => {
    const engine = await settled(page, ENGINE);
    expect(await settled(page, `${ELEMENT}?data=json`)).toBe(engine);
  });

  for (const data of ["properties", "json"])
    test(`takes its head's shape, from ${data === "json" ? "the JSON script" : "a property"}: one that isn't its grid's is said to be`, async ({ page }) => {
      const said: string[] = [];
      page.on("console", (m) => m.type() === "error" && said.push(m.text()));
      await page.goto(`${ELEMENT}?shape=1&data=${data}`);
      await expect.poll(() => said.filter((t) => /the shape .*24 rows of 40/.test(t))).toHaveLength(1);
    });

  test("keeps one engine when moved", async ({ page }) => {
    // The same theme change, on an element left in place and on one taken out and put back: the same frames drawn.
    const count = async (path: string) => {
      await settled(page, path);
      await frames(page);
      const before = await page.evaluate(() => window.fills());
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
      await frames(page);
      return (await page.evaluate(() => window.fills())) - before;
    };
    const stayed = await count(ELEMENT);
    expect(stayed).toBeGreaterThan(0);
    expect(await count(`${ELEMENT}?move=1`)).toBe(stayed);
  });

  test("takes light between 0 and 1", async ({ page }) => {
    const full = await settled(page, ENGINE);
    expect(await settled(page, `${ELEMENT}?light=2`)).toBe(full);
    expect(await settled(page, `${ELEMENT}?light=abc`)).toBe(full);
    expect(await settled(page, `${ELEMENT}?light=0.5`)).not.toBe(full);
  });

  test("shows its still picture until it draws", async ({ page }) => {
    await page.goto(`${ELEMENT}?still=1&wait=1`);
    const still = page.locator("word-portrait img[slot=still]");
    await expect(still).toBeVisible();
    await page.evaluate(() => window.give());
    await expect(page.locator("word-portrait")).toHaveAttribute("data-drawn", "");
    await expect(still).toBeHidden();
  });

  test("names its picture for screen readers", async ({ page }) => {
    await settled(page, ELEMENT);
    await expect(page.getByRole("img", { name: "A ring drawn in words" })).toHaveCount(1);
  });

  test("its still picture is never read beside it, whatever its alt says, and it has its name before it draws", async ({ page, browserName }) => {
    await page.goto(`${ELEMENT}?still=1&wait=1&alt=A+ring`);
    await expect(page.locator("word-portrait img[slot=still]")).toBeVisible();
    await expect(page.getByRole("img", { name: "A ring drawn in words" })).toHaveCount(1);
    await expect(page.locator("word-portrait slot").locator("..")).toHaveAttribute("aria-hidden", "true");
    // What a screen reader is given, asked of the browser itself: Playwright's own roles don't follow a slot.
    if (browserName !== "chromium") return;
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const named = nodes.filter((n) => !n.ignored && n.role?.value === "image").map((n) => n.name?.value);
    expect(named).toEqual(["A ring drawn in words"]);
  });

  test("a new light is drawn at once, by the portrait that is there", async ({ page }) => {
    const half = await settled(page, `${ELEMENT}?light=0.5`);
    await settled(page, ELEMENT);
    const before = await page.evaluate(() => window.fills());
    const now = await page.evaluate(() => {
      document.querySelector("word-portrait")!.setAttribute("light", "0.5");
      return window.pixels();
    });
    expect(now).toBe(half);
    await frames(page);
    expect((await page.evaluate(() => window.fills())) - before).toBe(1);
  });
});
