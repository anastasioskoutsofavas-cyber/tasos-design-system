// An example that shows nothing says why, by its address, and isn't waited for twice.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";

const page = (html: string) => `data:text/html,${encodeURIComponent(`<!doctype html><title>story</title>${html}`)}`;
const how = { root: ".chip", dark: "computer" } as const;

test("a story that fails is told in the words Storybook shows in its place, at once", async () => {
  const browser = await openBrowser();
  const from = Date.now();
  const failed = page('<body class="sb-show-errordisplay"><div class="chip"></div><h1 id="error-message">Cannot read properties of undefined</h1>');
  await expect(browser.show(failed, how)).rejects.toThrow(/^data:.* shows an error: Cannot read properties of undefined$/);
  expect(Date.now() - from).toBeLessThan(8000);
  await browser.close();
});

test("a story without the part's element says which, and where that is written; the second time without a wait", async () => {
  const browser = await openBrowser();
  const empty = page('<div class="chips"></div>');
  await expect(browser.show(empty, how)).rejects.toThrow(/ shows no \.chip\. Check "root" in its map\.$/);
  const from = Date.now();
  await expect(browser.sized(empty, how)).rejects.toThrow(/ shows no \.chip\./);
  await expect(browser.show(empty, how)).rejects.toThrow(/ shows no \.chip\./);
  expect(Date.now() - from).toBeLessThan(8000);
  // Another part's element in the same story is still looked for.
  await (await browser.show(empty, { ...how, root: ".chips" })).close();
  await browser.close();
});
