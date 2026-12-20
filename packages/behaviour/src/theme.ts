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
 * Makes a button the page's dark mode switch: its aria-checked follows the page, light or dark, and a click (or Space,
 * or Enter) turns the page. Returns the detach function.
 */
export function attachThemeSwitch(button: HTMLButtonElement): () => void {
  const show = () => button.setAttribute("aria-checked", String(isDark()));
  const turn = () => setDark(!isDark());
  show();
  const stop = onTheme(show);
  button.addEventListener("click", turn);
  return () => {
    stop();
    button.removeEventListener("click", turn);
  };
}
