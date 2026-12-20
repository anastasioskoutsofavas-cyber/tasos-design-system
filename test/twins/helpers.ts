// The twin pages: where each framework draws a case, and how a case is put in its state and screenshotted.
import type { Page } from "@playwright/test";
import type { Case } from "@tasos/cases";

export const reactPage = (id: string) => `http://localhost:4402/?case=${id}`;
export const astroPage = (id: string) => `http://localhost:4403/cases/${id}/`;

/** Opens a case's page, puts its part in the case's state, and returns the screenshot of the case. */
export async function shoot(page: Page, url: string, id: string, c: Case) {
  await page.goto(url);
  const frame = page.locator(`[data-case="${id}"]`);
  const part = frame.locator("[data-part]").first();
  await part.waitFor();
  // Every face of the font loaded, not only those the page has asked for yet.
  await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load()));
    await document.fonts.ready;
  });
  if (c.state === "hover") await part.hover();
  if (c.state === "focus-visible") {
    // One Tab first, so the browser takes the visitor for a keyboard user and draws the focus ring.
    await page.keyboard.press("Tab");
    await part.focus();
  }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return frame.screenshot({ animations: "disabled", caret: "hide" });
}
