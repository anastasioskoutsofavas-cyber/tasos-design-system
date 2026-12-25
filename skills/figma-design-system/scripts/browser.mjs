// Opens an example in a browser, still and at twice the density, in the theme and the state asked for. At normal density
// a browser draws a 1.5px line as 1px and says so when asked; at twice, it is 1.5.
import { createRequire } from "node:module";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { fontFirst } from "./translate.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("playwright").CDPSession} CDPSession */
/** How a project turns its dark theme on: an attribute's value or a class on the page's root, or only the computer's own setting. */
/** @typedef {{ attribute: string, on: string, off?: string } | { class: string } | "computer"} Dark */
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
const STILL = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important;caret-color:transparent!important}";

/** The computer's own setting, light or dark: a page may follow it alone, or beside a switch of its own. @param {Page} page @param {boolean} night */
const setComputer = (page, night) => page.emulateMedia({ colorScheme: night ? "dark" : "light" });

/** Turns the dark theme on or off, on a page that is shown. @param {Page} page @param {Dark} dark @param {boolean} night */
export async function turn(page, dark, night) {
  await setComputer(page, night);
  if (dark === "computer") return;
  await page.evaluate(
    ({ dark, night }) => {
      const el = document.documentElement;
      if ("class" in dark) el.classList.toggle(dark.class, night);
      else if (night) el.setAttribute(dark.attribute, dark.on);
      else if (dark.off) el.setAttribute(dark.attribute, dark.off);
      else el.removeAttribute(dark.attribute);
    },
    { dark, night },
  );
}

/**
 * Runs in the page: every list of fonts in it, each that is in `to` changed for another, and the fonts the page loads
 * itself. First the lists as the CSS writes them, so that a variable is still what gives the text its font; then as each
 * element has it, for what no rule says: a button's font is the browser's own.
 * @param {{ written: boolean, to: string[][] }} what
 */
function fontLists({ written, to }) {
  /** @type {Set<string>} */
  const found = new Set();
  const next = new Map(/** @type {[string, string][]} */ (to));
  /** @param {CSSStyleDeclaration} style @param {string} name @param {string} list @param {string} loud */
  const read = (style, name, list, loud) => {
    found.add(list);
    const other = next.get(list);
    if (other) style.setProperty(name, other, loud);
  };
  /** @param {CSSStyleSheet | null} sheet @returns {CSSRule[]} */
  const rulesOf = (sheet) => {
    try {
      return [...(sheet?.cssRules ?? [])];
    } catch {
      return []; // A stylesheet from another address keeps its rules to itself.
    }
  };
  /** @param {CSSRule[]} rules */
  const walk = (rules) => {
    for (const rule of rules) {
      const { style, cssRules } = /** @type {{ style?: CSSStyleDeclaration, cssRules?: CSSRuleList }} */ (rule);
      // The name a face is given is no list.
      if (style && !(rule instanceof CSSFontFaceRule)) {
        for (const name of [...style]) if (name === "font-family" || name.startsWith("--")) read(style, name, style.getPropertyValue(name).trim(), style.getPropertyPriority(name));
      }
      walk(rule instanceof CSSImportRule ? rulesOf(rule.styleSheet) : [...(cssRules ?? [])]);
    }
  };
  if (written) for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) walk(rulesOf(sheet));
  else for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("*"))) if (el.style) read(el.style, "font-family", getComputedStyle(el).fontFamily, "important");
  return { lists: [...found], loaded: [...document.fonts].map((f) => f.family.replace(/^["']|["']$/g, "").toLowerCase()) };
}

/** Puts the font each list is to be drawn in first, where it starts with one that comes with a computer. @param {Page} page @param {import("./translate.mjs").Fonts} [chosen] */
async function settleFonts(page, chosen) {
  for (const written of [true, false]) {
    const { lists, loaded } = await page.evaluate(fontLists, { written, to: [] });
    const to = lists.map((list) => [list, fontFirst(list, { loaded, chosen }) ?? ""]).filter(([, other]) => other);
    if (to.length) await page.evaluate(fontLists, { written, to });
  }
}

/** The element an example was shown for: the first its root finds. Every layer is looked for from this one, since a story may show more than one like it. */
export const MARKED = "[kit-part]";
/** What can have the keyboard. */
const FOCUSABLE = 'a[href], button:enabled, input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex^="-"])';

/** Storybook puts this in a story's place when the story fails. */
const FAILED = "body.sb-show-errordisplay";
/** What it keeps in each page for itself, hidden. A part's root may be a plain "button" or "h1", and those are in there too. */
const ITS_OWN = ".sb-preparing-story, .sb-preparing-docs, .sb-nopreview, .sb-errordisplay";

/**
 * A page that shows one example after another.
 * @param {import("playwright").BrowserContext} context @param {import("./translate.mjs").Fonts | undefined} fonts
 * @param {Map<string, Error>} lost the examples that showed nothing, so that none is waited for twice
 */
async function shower(context, fonts, lost) {
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  sessions.set(page, session);

  /**
   * Shows an example. The page is the same one each time.
   * @param {string} url @param {How} how
   */
  return async (url, { root, dark, theme = "Light", force = [] }) => {
    const known = lost.get(`${url} ${root}`);
    if (known) throw known;
    // Before it loads: a script may ask the computer's setting only then.
    await setComputer(page, theme === "Dark");
    const answer = await page.goto(url, { waitUntil: "load" });
    if (answer && !answer.ok() && answer.status() !== 304) throw new Error(`${url} isn't there (${answer.status()}).`);
    const miss = (/** @type {string} */ says) => {
      const error = new Error(`${url} ${says}`);
      lost.set(`${url} ${root}`, error);
      return error;
    };
    // A Storybook says when a story is there: its `play` is over by then, and its decorators' effects have run, one of which may set a theme.
    const told = await page.waitForFunction((failed) => {
      const { __STORYBOOK_ADDONS_CHANNEL__: channel } = /** @type {{ __STORYBOOK_ADDONS_CHANNEL__?: { last(name: string): any } }} */ (globalThis);
      return (!channel || document.querySelector(failed) || channel.last("storyRendered")) && { play: channel?.last("playFunctionThrewException")?.[0]?.message };
    }, FAILED, { timeout: 10_000 }).then((h) => h.jsonValue(), () => undefined);
    if (!told) throw miss("hasn't finished after 10 seconds: its play function, or what it loads, still runs.");
    if (told.play) throw miss(`isn't as its play function would have it: ${stripVTControlCharacters(told.play).split("\n")[0]}`);
    await page.evaluate(({ own, failed }) => {
      if (!document.querySelector(failed)) for (const el of document.querySelectorAll(own)) el.remove();
    }, { own: ITS_OWN, failed: FAILED });
    await page.waitForSelector(`${root}, ${FAILED}`, { state: "attached", timeout: 10_000 }).catch(() => undefined);
    if (!(await page.locator(root).count().catch(() => 0)) || (await page.locator(FAILED).count())) {
      const words = await page.locator(`${FAILED} #error-message`).textContent({ timeout: 1000 }).catch(() => "");
      throw miss(words ? `shows an error: ${words.trim()}` : `shows no ${root}. Check "root" in its map.`);
    }
    await page.locator(root).first().evaluate((el) => el.setAttribute("kit-part", ""));
    await page.addStyleTag({ content: STILL });
    await turn(page, dark, theme === "Dark");
    await settleFonts(page, fonts);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    documents.set(page, (await session.send("DOM.getDocument", { depth: 0 })).root.nodeId);
    for (const { selector, states } of force) {
      const isKey = (/** @type {string} */ s) => s === "focus" || s === "focus-visible";
      // In a browser what has :focus-visible has :focus too, and a reset may take the browser's own ring off there.
      const keys = states.includes("focus-visible") ? ["focus", "focus-visible"] : states.filter(isKey);
      const others = states.filter((s) => !isKey(s));
      // The keyboard is on what can have it, which in a field is its input, and what is round that knows (:focus-within).
      if (keys.length) await page.locator(selector).first().evaluate((el, can) => {
        const on = el.matches(can) ? el : (el.querySelector(can) ?? el);
        for (let e = /** @type {Element | null} */ (on); e; e = e === el ? null : e.parentElement) e.setAttribute("kit-focus", e === on ? "on" : "within");
      }, FOCUSABLE);
      const tell = async (/** @type {string} */ find, /** @type {string[]} */ forced) => {
        const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: documents.get(page) ?? 0, selector: find });
        for (const nodeId of nodeIds) await session.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: forced });
      };
      if (keys.length) {
        await tell('[kit-focus="within"]', ["focus-within"]);
        await tell('[kit-focus="on"]', ["focus-within", ...keys]);
      }
      const at = await nodeOf(page, selector);
      const itself = keys.length ? await page.locator(selector).first().getAttribute("kit-focus") : "";
      if (others.length || !keys.length) await session.send("CSS.forcePseudoState", { nodeId: at, forcedPseudoClasses: [...others, ...(itself ? ["focus-within"] : []), ...(itself === "on" ? keys : [])] });
    }
    return page;
  };
}

/**
 * @param {{ from?: string, width?: number, fonts?: import("./translate.mjs").Fonts }} [options] `width`: the window's, which
 *   parts that fill their place take; `fonts`: those a person chose
 */
export async function openBrowser({ from = process.cwd(), width = 1024, fonts } = {}) {
  // On Linux a browser with no window rounds each letter to whole pixels unless it is told not to, and Figma never does.
  const browser = await playwright(from).chromium.launch({ args: ["--force-device-scale-factor=2", `--window-size=${width},700`, "--hide-scrollbars", "--font-render-hinting=none"] });
  /** @type {Map<string, Error>} */
  const lost = new Map();
  const show = await shower(await browser.newContext({ viewport: null, reducedMotion: "reduce" }), fonts, lost);
  /** @type {typeof show | undefined} */
  let sized;
  return {
    show,
    /** Shows an example in a window whose width can be changed, for a person who hasn't asked for less motion. @param {string} url @param {How} how */
    async sized(url, how) {
      sized ??= await shower(await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: "no-preference" }), fonts, lost);
      return sized(url, how);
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
 * When a page has no file for the weight its words ask for: those it has the font in, the one the browser takes instead,
 * and whether it thickens that itself.
 * @param {Page} page @param {string} family @param {number} weight
 * @returns {Promise<{ has: string[], drawn: number, thickened: boolean } | undefined>}
 */
export const otherWeight = (page, family, weight) =>
  page.evaluate(({ name, weight }) => {
    const words = /** @type {Record<string, number>} */ ({ normal: 400, bold: 700 });
    const has = [...document.fonts].filter((f) => f.status !== "error" && f.family.replace(/^["']|["']$/g, "").toLowerCase() === name).map((f) => f.weight.split(" ").map((w) => words[w] ?? Number(w)));
    if (!has.length || has.some(([from, to = from]) => from <= weight && weight <= to)) return undefined;
    const near = has.map(([from, to = from]) => (weight < from ? from : to));
    const [lighter, bolder] = [Math.max(...near.filter((w) => w < weight)), Math.min(...near.filter((w) => w > weight))];
    // The rule of CSS: a regular looks up to 500 first, what is lighter than that below it, what is bolder above it.
    const up = lighter === -Infinity || (bolder < Infinity && (weight > 500 || (weight >= 400 && bolder <= 500)));
    const drawn = up ? bolder : lighter;
    return { has: [...new Set(has.map((w) => w.join(" to ")))], drawn, thickened: weight >= 600 && drawn < 600 };
  }, { name: family.toLowerCase(), weight });

/**
 * The font an element's words were drawn in, when it isn't the one they name: a page can name a font it never loads,
 * and is then as wide as another. A font the page loads under that name is taken at its word, since its file may call it by
 * another; one it loads under another name is another font.
 * @param {Page} page @param {string} selector @param {string} family @returns {Promise<string | undefined>}
 */
export async function otherFont(page, selector, family) {
  const nodeId = await nodeOf(page, selector);
  const drawn = async () => (await sessionOf(page).send("CSS.getPlatformFontsForNode", { nodeId })).fonts;
  let fonts = await drawn();
  if (!fonts.length) {
    // An element with no box of its own (display: contents) says nothing of its words until it has one.
    const el = page.locator(selector).first();
    const style = await el.getAttribute("style");
    await el.evaluate((e) => {
      /** @type {HTMLElement} */ (e).style.setProperty("display", "inline", "important");
      e.getBoundingClientRect(); // The browser lays it out now, and not when it next draws.
    });
    fonts = await drawn();
    await el.evaluate((e, style) => (style === null ? e.toggleAttribute("style", false) : e.setAttribute("style", style)), style);
  }
  const named = family.toLowerCase();
  const loaded = await page.evaluate((name) => [...document.fonts].some((f) => f.status === "loaded" && f.family.replace(/^["']|["']$/g, "").toLowerCase() === name), named);
  // A computer's own may have its weight after its name: "Inter Medium", but not "Interstate".
  const found = fonts.some((f) => (f.isCustomFont ? loaded : `${f.familyName.toLowerCase()} `.startsWith(`${named} `)));
  return found || !fonts.length ? undefined : fonts[0].familyName.replace(/^\.SF NS.*/, "the system's own font");
}
