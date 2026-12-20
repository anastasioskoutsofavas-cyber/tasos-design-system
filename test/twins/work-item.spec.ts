// A visited work item is drawn in the grey, the same in React and Astro. Only Chromium's full browser keeps the visits
// it draws, and only in a profile of its own: Chromium's headless shell and Playwright's WebKit draw every link as
// unvisited, so this test opens its own browser, and runs once.
import { chromium, expect, test } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { astroPage, reactPage } from "./helpers.js";

test("a visited work item is drawn in the grey", async ({ browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium's full browser draws visited links in a test");
  const profile = mkdtempSync(join(tmpdir(), "visits-"));
  const browser = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    viewport: { width: 800, height: 600 },
    deviceScaleFactor: 1,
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
    }
    expect(visited[0]!.equals(visited[1]!)).toBe(true);
  } finally {
    await browser.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
