// Every part keeps its layout under the two resets sites load most, Bootstrap's Reboot and normalize.css, whether a
// reset comes before the parts' styles or after them (Next can put a package's CSS either side of the page's own): a
// part's layout rules weigh two element names, and a reset's rules for elements weigh one. Its looks weigh nothing, so
// a reset may recolour a part; this test reads where each box is and how big, not how it is painted. The page's own
// type and box sizing round the case are the page's business, so they are kept as they were drawn without a reset.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";
import { cases, type Case } from "@tasos/cases";
import { astroPage, prepare, reactPage } from "./helpers.js";

const require = createRequire(import.meta.url);
const resets = {
  Reboot: readFileSync(require.resolve("bootstrap/dist/css/bootstrap-reboot.css"), "utf8"),
  normalize: readFileSync(require.resolve("normalize.css/normalize.css"), "utf8"),
};

/** What the page round a case gives it, kept as drawn without a reset: its type and its box sizing. */
const kept = ["box-sizing", "font-family", "font-size", "font-weight", "line-height", "letter-spacing", "word-spacing"];

/** Every element in the case's frame: its tag, its part and its box from the frame's corner, to a quarter pixel. */
async function boxes(page: Page, id: string): Promise<string[]> {
  return page.locator(`[data-case="${id}"]`).evaluate((frame) => {
    const at = frame.getBoundingClientRect();
    const q = (n: number) => Math.round(n * 4) / 4;
    return [...frame.querySelectorAll("*")].map((el) => {
      const box = el.getBoundingClientRect();
      const part = el.getAttribute("data-part");
      const name = el.tagName.toLowerCase() + (part ? `[${part}]` : "");
      return `${name} ${q(box.left - at.left)} ${q(box.top - at.top)} ${q(box.width)}×${q(box.height)}`;
    });
  });
}

/** Opens the case with a reset loaded first (straight after <head>) or last (once the page is drawn). */
async function withReset(page: Page, url: string, id: string, c: Case, css: string, first: boolean, type: object) {
  if (first) {
    await page.route(
      (u) => u.href === url,
      async (route) => {
        const response = await route.fetch();
        const html = (await response.text()).replace(/<head[^>]*>/i, (head) => `${head}<style>${css}</style>`);
        await route.fulfill({ response, body: html });
      },
    );
  }
  await prepare(page, url, id, c, async () => {
    if (!first) await page.addStyleTag({ content: css });
    await page.locator(`[data-case="${id}"]`).evaluate((frame: HTMLElement, type) => {
      for (const [name, value] of Object.entries(type)) frame.style.setProperty(name, value);
    }, type);
  });
  await page.unrouteAll();
}

for (const [part, list] of Object.entries(cases)) {
  for (const c of list) {
    const id = `${part}/${c.name}`;
    test(`${id}: neither reset moves anything`, async ({ page }) => {
      for (const url of [reactPage(id), astroPage(id)]) {
        const frame = await prepare(page, url, id, c);
        const drawn = await boxes(page, id);
        const type = await frame.evaluate((frame, kept) => {
          const style = getComputedStyle(frame);
          return Object.fromEntries(kept.map((name) => [name, style.getPropertyValue(name)]));
        }, kept);
        for (const [name, css] of Object.entries(resets)) {
          for (const first of [true, false]) {
            await withReset(page, url, id, c, css, first, type);
            expect.soft(await boxes(page, id), `${url}: ${name} loaded ${first ? "first" : "last"}`).toEqual(drawn);
          }
        }
      }
    });
  }
}
