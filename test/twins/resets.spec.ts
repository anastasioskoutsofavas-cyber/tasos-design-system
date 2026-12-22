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
async function withReset(
  page: Page,
  url: string,
  id: string,
  c: Case,
  css: string,
  first: boolean,
  type: Record<string, string>,
) {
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
    await frameStyle(page, id, type);
  });
  await page.unrouteAll();
}

/** Sets properties inline on a case's frame. */
async function frameStyle(page: Page, id: string, style: Record<string, string>) {
  await page.locator(`[data-case="${id}"]`).evaluate((frame: HTMLElement, style) => {
    for (const [name, value] of Object.entries(style)) frame.style.setProperty(name, value);
  }, style);
}

/**
 * One test per case of the parts named (every part if none is): no reset, loaded first or last, moves a box. `own` is
 * set on the frame with and without a reset, as a page would set it round the part.
 */
function eachCase(parts?: string[], own: Record<string, string> = {}) {
  for (const [part, list] of Object.entries(cases)) {
    if (parts && !parts.includes(part)) continue;
    for (const c of list) {
      const id = `${part}/${c.name}`;
      test(`${id}: neither reset moves anything`, async ({ page }) => {
        for (const url of [reactPage(id), astroPage(id)]) {
          const frame = await prepare(page, url, id, c, () => frameStyle(page, id, own));
          const drawn = await boxes(page, id);
          const type = await frame.evaluate((frame, kept) => {
            const style = getComputedStyle(frame);
            return Object.fromEntries(kept.map((name) => [name, style.getPropertyValue(name)]));
          }, kept);
          Object.assign(type, own);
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
}

eachCase();

test.describe("on a phone's touch screen", () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true });
  // The parts with rules of their own for a narrow screen or a coarse pointer, the field set larger than it is drawn,
  // as a page sets it: its rules then draw sizes of their own, not the type around it.
  const field = { "--field-size": "12px", "--field-line": "18px", "--field-scale": "0.75" };
  eachCase(["text-field", "input-box", "question-picker", "work-item", "work-list", "diagram", "window", "terminal"], field);
});

// A drag handle would let a visitor resize what the part sizes: Reboot asks for one on every text area.
test("text-field/three-lines: no reset makes the field resizable", async ({ page }) => {
  const id = "text-field/three-lines";
  const c = cases["text-field"].find((c) => c.name === "three-lines");
  if (!c) throw new Error(`no case ${id}`);
  for (const url of [reactPage(id), astroPage(id)]) {
    for (const [name, css] of Object.entries(resets)) {
      await prepare(page, url, id, c, async () => {
        await page.addStyleTag({ content: css });
      });
      await expect(page.locator(`[data-case="${id}"] textarea`), `${url}: ${name}`).toHaveCSS("resize", "none");
    }
  }
});
