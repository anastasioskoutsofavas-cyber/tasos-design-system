// The markup sites find the atoms by, the same in both frameworks: the lights as three <i> in a span screen readers
// skip, the cursor skipped too, a key as a <kbd>, and a link as an <a>.
import { expect, test } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: the lights are three <i> in a span screen readers skip`, async ({ page }) => {
    await page.goto(url("lights/light"));
    await expect(page.locator("span[data-part='lights'][aria-hidden='true'] > i")).toHaveCount(3);
  });

  test(`${framework}: the cursor is skipped by screen readers`, async ({ page }) => {
    await page.goto(url("cursor/still"));
    await expect(page.locator("span[data-part='cursor']")).toHaveAttribute("aria-hidden", "true");
  });

  test(`${framework}: a key is a <kbd> holding its name`, async ({ page }) => {
    await page.goto(url("key/esc"));
    await expect(page.locator("kbd[data-part='key']")).toHaveText("Esc");
  });

  test(`${framework}: a link is an <a> going where it says`, async ({ page }) => {
    await page.goto(url("link/plain"));
    await expect(page.locator("a[data-part='link']")).toHaveAttribute("href", "#notes");
    await expect(page.locator("a[data-part='link']")).toHaveText("Read the notes");
  });
}
