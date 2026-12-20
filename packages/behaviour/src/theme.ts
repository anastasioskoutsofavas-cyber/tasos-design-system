/**
 * Light or dark: the visitor's own choice, never the system's. A page is light until the visitor switches dark mode
 * on; the choice is kept in localStorage under THEME_KEY and shown as `data-theme` on <html>.
 */
export const THEME_KEY = "theme";

/**
 * For a site to inline at the top of its <body> (or in its <head>): it runs as the page is read, before the first
 * paint, so a visitor who chose dark never sees the light page flash first.
 */
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`;

/** Whether the page is dark now. */
export const isDark = (): boolean => document.documentElement.dataset.theme === "dark";

/** Calls `change` whenever the page turns light or dark; returns the unsubscribe. */
export function onTheme(change: () => void): () => void {
  const mo = new MutationObserver(change);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

/** Turns dark mode on or off, and keeps the choice for later visits. */
export function setDark(dark: boolean): void {
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the choice holds for this page only.
  }
}

/**
 * Where a switch keeps its detach: on the button itself, under a symbol from the global registry, so every copy of this
 * package on a page (two bundles can each carry one) sees the same mark.
 */
const ATTACHED = Symbol.for("tasos.theme-switch");
type Marked = HTMLButtonElement & { [ATTACHED]?: () => void };

/**
 * Makes a button the page's dark mode switch: its aria-checked follows the page, light or dark, and a click (or Space,
 * or Enter) turns the page. Returns the detach function. A button already attached keeps its one switch, and gets the
 * same detach back: two clicks' worth of handlers would turn the page and turn it back.
 */
export function attachThemeSwitch(button: HTMLButtonElement): () => void {
  const marked = button as Marked;
  const already = marked[ATTACHED];
  if (already) return already;
  const show = () => button.setAttribute("aria-checked", String(isDark()));
  const turn = () => setDark(!isDark());
  show();
  const stop = onTheme(show);
  button.addEventListener("click", turn);
  const detach = () => {
    stop();
    button.removeEventListener("click", turn);
    // Only this switch's own mark: a detach kept from before must not let go of a switch attached since.
    if (marked[ATTACHED] === detach) delete marked[ATTACHED];
  };
  marked[ATTACHED] = detach;
  return detach;
}
