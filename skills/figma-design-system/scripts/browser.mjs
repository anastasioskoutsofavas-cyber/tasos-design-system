// Opens an example in a browser, still and at twice the density, in the theme and the state asked for. At normal density
// a browser draws a 1.5px line as 1px and says so when asked; at twice, it is 1.5.
import { createRequire } from "node:module";
import { join } from "node:path";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("playwright").CDPSession} CDPSession */
/** How a project turns its dark theme on, on the page's root: an attribute's value, or a class. */
/** @typedef {{ attribute: string, on: string, off?: string } | { class: string }} Dark */
/**
 * @typedef {{
 *   root: string, dark: Dark, theme?: "Light" | "Dark",
 *   force?: { selector: string, states: string[] }[],
 * }} How
 */

/** The browser's own protocol for each page shown: states are set through it, and rules read from it. @type {WeakMap<Page, CDPSession>} */
const sessions = new WeakMap();
/** The page's document, by the protocol's name for it. Asking for it again would drop the states set on it. @type {WeakMap<Page, number>} */
const documents = new WeakMap();
/** @param {Page} page */
export const sessionOf = (page) => {
  const session = sessions.get(page);
  if (!session) throw new Error("This page wasn't opened by openBrowser().");
  return session;
};

/** Playwright, from the project the skill is used in. @param {string} from @returns {typeof import("playwright")} */
function playwright(from) {
  const require = createRequire(join(from, "package.json"));
  for (const name of ["@playwright/test", "playwright"]) {
    try {
      return require(name);
    } catch {
      // The next name, then the sentence below.
    }
  }
  throw new Error(`Playwright isn't installed in ${from}. Run: npm install --save-dev @playwright/test && npx playwright install chromium`);
}

/** Nothing moves while it is measured. */
const STILL = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";

/** @param {{ from?: string, width?: number }} [options] `width`: the window's, which parts that fill their place take */
export async function openBrowser({ from = process.cwd(), width = 1024 } = {}) {
  const browser = await playwright(from).chromium.launch({ args: ["--force-device-scale-factor=2", `--window-size=${width},700`, "--hide-scrollbars"] });
  const context = await browser.newContext({ viewport: null, reducedMotion: "reduce" });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  sessions.set(page, session);

  return {
    /**
     * Shows an example. The page is the same one each time.
     * @param {string} url @param {How} how
     */
    async show(url, { root, dark, theme = "Light", force = [] }) {
      const answer = await page.goto(url, { waitUntil: "load" });
      if (answer && !answer.ok() && answer.status() !== 304) throw new Error(`${url} isn't there (${answer.status()}).`);
      await page.waitForSelector(root, { state: "attached", timeout: 10_000 }).catch((cause) => {
        throw new Error(`${url} shows no ${root}.`, { cause });
      });
      await page.addStyleTag({ content: STILL });
      await page.evaluate(
        ({ dark, night }) => {
          const el = document.documentElement;
          if ("class" in dark) el.classList.toggle(dark.class, night);
          else if (night) el.setAttribute(dark.attribute, dark.on);
          else if (dark.off) el.setAttribute(dark.attribute, dark.off);
          else el.removeAttribute(dark.attribute);
        },
        { dark, night: theme === "Dark" },
      );
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await session.send("DOM.enable");
      await session.send("CSS.enable");
      documents.set(page, (await session.send("DOM.getDocument", { depth: 0 })).root.nodeId);
      for (const { selector, states } of force) {
        await session.send("CSS.forcePseudoState", { nodeId: await nodeOf(page, selector), forcedPseudoClasses: states });
      }
      return page;
    },
    close: () => browser.close(),
  };
}

/** The protocol's name for an element. @param {Page} page @param {string} selector */
export async function nodeOf(page, selector) {
  const { nodeId } = await sessionOf(page).send("DOM.querySelector", { nodeId: documents.get(page) ?? 0, selector });
  if (!nodeId) throw new Error(`There is no ${selector} on ${page.url().slice(0, 120)}.`);
  return nodeId;
}

/**
 * The font an element's words were drawn in, when it isn't the one they name: a page can name a font it never loads,
 * and is then as wide as another. A font the page loads itself is taken at its word, since its file may call it by
 * another name.
 * @param {Page} page @param {string} selector @param {string} family @returns {Promise<string | undefined>}
 */
export async function otherFont(page, selector, family) {
  const { fonts } = await sessionOf(page).send("CSS.getPlatformFontsForNode", { nodeId: await nodeOf(page, selector) });
  const found = fonts.some((f) => f.isCustomFont || f.familyName.toLowerCase().startsWith(family.toLowerCase()));
  return found || !fonts.length ? undefined : fonts[0].familyName.replace(/^\.SF NS.*/, "the system's own font");
}
