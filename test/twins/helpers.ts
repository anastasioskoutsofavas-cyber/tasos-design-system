// The twin pages: where each framework draws a case, and how a case is put in its state and screenshotted.
import { expect, type Locator, type Page } from "@playwright/test";
import type { Case } from "@tasos/cases";

export const reactPage = (id: string) => `http://localhost:4402/?case=${id}`;
export const astroPage = (id: string) => `http://localhost:4403/cases/${id}/`;
export const vuePage = (id: string) => `http://localhost:4405/vue/?case=${id}`;
export const sveltePage = (id: string) => `http://localhost:4405/svelte/?case=${id}`;
export const angularPage = (id: string) => `http://localhost:4405/angular/?case=${id}`;

/** The same pages, drawing a probe: what no case shows. */
export const compiledProbe = (framework: string, probe: string) =>
  `http://localhost:4405/${framework.toLowerCase()}/?probe=${probe}`;

/** The frameworks the parts are compiled to, and where each draws a case. */
export const compiledPages = [
  ["Vue", vuePage],
  ["Svelte", sveltePage],
  ["Angular", angularPage],
] as const;

/** Waits until a portrait has drawn, and checks that there are letters on its canvas. */
export async function portraitDrawn(within: Locator) {
  await within.locator('[data-part="word-portrait"][data-drawn]').waitFor();
  const inked = await within.locator("canvas").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) > 60) n++;
    return n / (d.length / 4);
  });
  expect(inked, "the share of the canvas its letters ink").toBeGreaterThan(0.005);
}

/**
 * Opens a case's page and puts its part in the case's state; returns the case's frame. `drawn`, if given, runs once the
 * page is drawn and its fonts loaded, before the state is set.
 */
export async function prepare(page: Page, url: string, id: string, c: Case, drawn?: () => Promise<void>) {
  await page.goto(url);
  const frame = page.locator(`[data-case="${id}"]`);
  // The first part shown: a closed window is there, hidden, before its tab.
  const part = frame.locator("[data-part]").filter({ visible: true }).first();
  await part.waitFor();
  // Every face of the font loaded, not only those the page has asked for yet.
  const fonts = () =>
    page.evaluate(async () => {
      await Promise.all([...document.fonts].map((f) => f.load()));
      await document.fonts.ready;
    });
  await fonts();
  if (drawn) {
    await drawn();
    await fonts();
  }
  // A portrait starts once its page is idle: two that haven't drawn would look the same, and prove nothing.
  if (id.startsWith("word-portrait/")) await portraitDrawn(frame);
  if (c.state === "hover") await part.hover();
  if (c.state === "focus-visible") {
    // One Tab first, so the browser takes the visitor for a keyboard user and draws the focus ring.
    await page.keyboard.press("Tab");
    await part.focus();
  }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return frame;
}

/** Opens a case's page, puts its part in the case's state, and returns the screenshot of the case. */
export async function shoot(page: Page, url: string, id: string, c: Case) {
  const frame = await prepare(page, url, id, c);
  return frame.screenshot({ animations: "disabled", caret: "hide" });
}
