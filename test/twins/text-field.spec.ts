// The text field, in both frameworks: typing, its lines, and its size on a touch screen.
import { expect, test, type Locator } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

const field = "[data-part='text-field']";
const lineHeight = (f: Locator) => f.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
const drawnHeight = async (f: Locator) => (await f.boundingBox())!.height;

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test.describe(framework, () => {
    test("typing shows in the field", async ({ page }) => {
      await page.goto(url("text-field/empty"));
      const f = page.locator(field);
      await f.click();
      await page.keyboard.type("Ada's notes");
      await expect(f).toHaveValue("Ada's notes");
    });

    test("lines [2, 4] start at two lines and stop at four", async ({ page }) => {
      await page.goto(url("text-field/three-lines"));
      const f = page.locator(`textarea${field}`);
      const line = await lineHeight(f);
      expect(await drawnHeight(f)).toBeCloseTo(3 * line, 0);
      await f.fill("one line");
      expect(await drawnHeight(f)).toBeCloseTo(2 * line, 0);
      await f.fill("1\n2\n3\n4\n5\n6");
      expect(await drawnHeight(f)).toBeCloseTo(4 * line, 0);
      expect(await f.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
    });

    test.describe("on a touch screen", () => {
      test.use({ hasTouch: true });

      test("the field is set at 16px and drawn at its place's size", async ({ page }) => {
        for (const [id, lines] of [["text-field/typed", 1], ["text-field/three-lines", 3]] as const) {
          await page.goto(url(id));
          // A place set in 12px type on 18px lines, as a small window is: 12 / 0.75 sets the field at 16px.
          await page.addStyleTag({ content: "[data-case] { --field-size: 12px; --field-line: 18px; --field-scale: 0.75 }" });
          const f = page.locator(field);
          await expect(f).toHaveCSS("font-size", "16px");
          expect(await drawnHeight(f)).toBeCloseTo(lines * 18, 0);
        }
      });
    });
  });
}

test("React: a ref given to the field reaches the field itself", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=text-field-ref");
  await expect(page.locator(`textarea${field}`)).toHaveAttribute("data-ref", "textarea");
});

test("a one-line field takes the kind of text it holds, in both frameworks", async ({ page }) => {
  for (const url of ["http://localhost:4402/?probe=text-field-email", "http://localhost:4403/email/"]) {
    await page.goto(url);
    await expect(page.locator("input[data-part='text-field']")).toHaveAttribute("type", "email");
  }
});
