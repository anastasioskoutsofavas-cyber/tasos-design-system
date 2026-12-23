/** The letter an option is shown with: A, B, C… */
export function letter(i: number): string {
  return String.fromCharCode(65 + i);
}

/** The option a key picks, by its letter (either case) or its number from 1; -1 when the key picks none. */
export function optionForKey(key: string, count: number): number {
  if (key.length !== 1) return -1;
  const n = /[1-9]/.test(key) ? Number(key) - 1 : key.toUpperCase().charCodeAt(0) - 65;
  return n >= 0 && n < count ? n : -1;
}

/** What a question tells its caller: an option picked outright, and Enter. Read as each happens, so it may change. */
export type ChoiceListeners = { pick?: (value: string) => void; enter?: () => void };

const ATTACHED = Symbol.for("tasos.choice");
type Marked = HTMLFieldSetElement & { [ATTACHED]?: () => void };

const OWN = '[data-part="question-picker-other"]';

/**
 * Makes a question picker's fieldset answer as Claude Code's questions do. Its options are real radios, so arrows
 * choose and a form sends the answer without this; this adds the rest:
 *
 * - A letter or a number picks its option, unless a modifier is held or it is typed in the own words: it clicks the
 *   option's radio (so every framework hears the radio's own change), moves the focus there or into the own words
 *   when the option holds them, and calls `pick`.
 * - Enter on an option or in the own words, when `on.enter` is there and no input method is composing or has just
 *   ended, is taken from the browser and calls it. Enter anywhere else in the fieldset, as on a link in the hint, is
 *   left to the browser.
 * - A click on an option from the pointer, not in the own words, calls `pick` once the browser is done with the click,
 *   so whatever the pick moves the focus to keeps it. Arrows and the space bar click a radio too, with no count of
 *   clicks: those only choose.
 * - Typing in the own words, or clicking or tapping into them, chooses their option. Tabbing through them leaves
 *   the answer as it is.
 *
 * A fieldset is attached once; attaching it again returns the first detach. The function returned takes it all off.
 */
export function attachChoice(root: HTMLFieldSetElement, on: ChoiceListeners = {}): () => void {
  const marked = root as Marked;
  const already = marked[ATTACHED];
  if (already) return already;

  const radios = () => [...root.querySelectorAll<HTMLInputElement>("input[type=radio]")];
  const inOwnWords = (target: EventTarget | null) => target instanceof Element && target.closest(OWN) !== null;
  /** An option's radio or the own words: where Enter answers the question. */
  const answering = (target: EventTarget | null) =>
    target instanceof HTMLInputElement && (target.type === "radio" || inOwnWords(target));
  const radioOf = (inside: Element) =>
    inside.closest('[data-part="question-picker-option"]')?.querySelector<HTMLInputElement>("input[type=radio]");

  const keydown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && on.enter) {
      // WebKit sends the Enter that commits an input method's words after the composition has ended, with key code 229.
      if (e.isComposing || e.keyCode === 229 || !answering(e.target)) return;
      e.preventDefault();
      on.enter();
      return;
    }
    // In the own words, a letter is a letter; with a modifier, it is the browser's or the system's shortcut.
    if (inOwnWords(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const all = radios();
    const radio = all[optionForKey(e.key, all.length)];
    if (!radio) return;
    e.preventDefault();
    // Held down, the key repeats: it has picked already.
    if (e.repeat) return;
    radio.click();
    const own = radio.closest('[data-part="question-picker-option"]')?.querySelector<HTMLElement>(`${OWN} input`);
    (own ?? radio).focus();
    on.pick?.(radio.value);
  };

  const click = (e: MouseEvent) => {
    if (e.detail === 0 || inOwnWords(e.target) || !(e.target instanceof Element)) return;
    const radio = radioOf(e.target);
    if (!radio) return;
    setTimeout(() => on.pick?.(radio.value), 0);
  };

  /** The own words' option is chosen by typing in them or clicking into them; the focus passing through doesn't. */
  const choose = (e: Event) => {
    if (!inOwnWords(e.target) || !(e.target instanceof Element)) return;
    const radio = radioOf(e.target);
    if (radio && !radio.checked) radio.click();
  };

  root.addEventListener("keydown", keydown);
  root.addEventListener("click", click);
  root.addEventListener("input", choose);
  root.addEventListener("click", choose);
  const detach = () => {
    root.removeEventListener("keydown", keydown);
    root.removeEventListener("click", click);
    root.removeEventListener("input", choose);
    root.removeEventListener("click", choose);
    if (marked[ATTACHED] === detach) delete marked[ATTACHED];
  };
  marked[ATTACHED] = detach;
  return detach;
}
