// The dark mode switch, in every framework, on a page that keeps the visitor's choice as a site does.
import { expect, test, type Page } from "@playwright/test";
import { compiledPages, compiledProbe } from "./helpers.js";

const pages = [
  ["React", "http://localhost:4402/theme.html"],
  ["Astro", "http://localhost:4403/theme/"],
  ...compiledPages.map(([framework]) => [framework, compiledProbe(framework, "theme")] as const),
] as const;

const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? "light");
const stored = (page: Page) => page.evaluate(() => localStorage.getItem("theme"));

for (const [framework, url] of pages) {
  test.describe(framework, () => {
    test("a click turns the page dark, checks the switch and keeps the choice", async ({ page }) => {
      await page.goto(url);
      const moon = page.getByRole("switch", { name: "Dark mode" });
      await expect(moon).toHaveAttribute("aria-checked", "false");
      await moon.click();
      await expect(moon).toHaveAttribute("aria-checked", "true");
      expect(await theme(page)).toBe("dark");
      expect(await stored(page)).toBe("dark");
      await page.reload();
      await expect(moon).toHaveAttribute("aria-checked", "true");
      expect(await theme(page)).toBe("dark");
      await moon.click();
      await expect(moon).toHaveAttribute("aria-checked", "false");
      expect(await theme(page)).toBe("light");
      expect(await stored(page)).toBe("light");
    });

    test("Space and Enter turn it", async ({ page }) => {
      await page.goto(url);
      const moon = page.getByRole("switch", { name: "Dark mode" });
      await expect(moon).toHaveAttribute("aria-checked", "false");
      await moon.focus();
      await page.keyboard.press("Space");
      await expect(moon).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Enter");
      await expect(moon).toHaveAttribute("aria-checked", "false");
      expect(await theme(page)).toBe("light");
    });

    test("a stored dark page loads checked", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("theme", "dark"));
      await page.goto(url);
      await expect(page.getByRole("switch", { name: "Dark mode" })).toHaveAttribute("aria-checked", "true");
      expect(await theme(page)).toBe("dark");
    });

    test("the switch works with storage blocked", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException("The operation is insecure.", "SecurityError");
        };
      });
      await page.goto(url);
      const moon = page.getByRole("switch", { name: "Dark mode" });
      await expect(moon).toHaveAttribute("aria-checked", "false");
      await moon.click();
      await expect(moon).toHaveAttribute("aria-checked", "true");
      expect(await theme(page)).toBe("dark");
      expect(errors).toEqual([]);
    });

    test("it is at least 24 by 24", async ({ page }) => {
      await page.goto(url);
      const box = await page.getByRole("switch", { name: "Dark mode" }).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(24);
      expect(box!.height).toBeGreaterThanOrEqual(24);
    });
  });
}

test("Astro: on a site with the client router, the moon on a page it swaps in turns the page, once a click", async ({ page }) => {
  await page.goto("http://localhost:4403/router/one/");
  // Kept on the window: it stays only if the router swaps the next page in, and it settles once that page has landed.
  await page.evaluate(() => {
    const landed = new Promise((done) => document.addEventListener("astro:page-load", done, { once: true }));
    Object.assign(window, { landed });
  });
  await page.getByRole("link", { name: "The second page" }).click();
  await expect(page).toHaveTitle(/Page two/);
  expect(await page.evaluate(() => "landed" in window)).toBe(true);
  await page.evaluate(() => (window as unknown as { landed: Promise<unknown> }).landed);
  const moon = page.getByRole("switch", { name: "Dark mode" });
  await moon.click();
  await expect(moon).toHaveAttribute("aria-checked", "true");
  expect(await theme(page)).toBe("dark");
  await moon.click();
  await expect(moon).toHaveAttribute("aria-checked", "false");
  expect(await theme(page)).toBe("light");
});

test("Astro: a moon the Astro script didn't draw is left alone", async ({ page }) => {
  // A React moon on an Astro page carries the same data-part: only Astro's own markup is the Astro script's.
  await page.goto("http://localhost:4403/theme/");
  await page.evaluate(() => {
    const other = document.createElement("button");
    other.type = "button";
    other.dataset.part = "theme-switch";
    other.setAttribute("role", "switch");
    other.setAttribute("aria-checked", "false");
    other.setAttribute("aria-label", "Elsewhere");
    document.body.append(other);
    document.dispatchEvent(new Event("astro:page-load"));
  });
  await page.getByRole("switch", { name: "Elsewhere" }).click();
  expect(await theme(page)).toBe("light");
});
