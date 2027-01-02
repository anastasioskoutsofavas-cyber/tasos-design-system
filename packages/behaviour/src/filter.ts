const part = <E extends HTMLElement>(within: HTMLElement, name: string) => within.querySelector<E>(`[data-part="${name}"]`)!;

/** Where a filter keeps its detach: on the filter itself, under symbols every copy of this package knows. */
const FOLDING = Symbol.for("tasos.filter.fold");
const ATTACHED = Symbol.for("tasos.filter");
type Marked = HTMLElement & { [FOLDING]?: () => void; [ATTACHED]?: () => void };

/** The box that scrolls an element, as `position: sticky` sees it: the nearest one around it, or none, where the page does. */
function scroller(element: HTMLElement): HTMLElement | undefined {
  for (let box = element.parentElement; box && box !== document.body; box = box.parentElement)
    if (/auto|scroll|hidden/.test(getComputedStyle(box).overflowY)) return box;
}

/** Where such a box starts holding what sticks in it, in the window: inside its border and its padding. */
const edge = (box: HTMLElement) => box.getBoundingClientRect().top + box.clientTop + parseFloat(getComputedStyle(box).paddingTop);

/**
 * Folds a filter's words away once they are scrolled past: one thin line stays under whatever is fixed above it
 * (`--filter-top`), and the page under it doesn't move, as the filter keeps its room. Its button brings the words back
 * down over the page; they go up again at a choice, at Escape, at a press outside, when the focus goes elsewhere and
 * when there is room for the lines again. A word chosen in the folded line brings the page to the first of what it
 * leaves. In a box that scrolls it does the same at the top of the box. Returns the detach function; a filter already
 * folding keeps its one set of handlers, and gets the same detach back.
 */
export function attachFold(filter: HTMLElement): () => void {
  const marked = filter as Marked;
  const already = marked[FOLDING];
  if (already) return already;
  const button = part<HTMLButtonElement>(filter, "filter-menu");
  const words = part<HTMLElement>(filter, "filter-words");

  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  const open = (yes: boolean) => {
    button.setAttribute("aria-expanded", String(yes));
    words.toggleAttribute("data-open", yes);
  };

  const drawn = () => button.getClientRects().length > 0;

  const fold = (yes: boolean) => {
    if (filter.dataset.folded === String(yes)) return;
    const held = document.activeElement;
    filter.dataset.folded = String(yes);
    // Where the button goes, the words are the lines again. Where it stays, they stay down: the page can move by itself, as
    // when a word leaves only a few.
    if (!yes && !drawn()) open(false);
    // The focus is never left on what goes away: from the words it goes to the button, and from the button to the word chosen.
    if (yes && !isOpen() && words.contains(held)) button.focus({ preventScroll: true });
    else if (held === button && !drawn()) words.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  // The room its words take, kept while they are folded. Read unfolded, so folded it unfolds for the reading: nothing
  // is drawn in between.
  const measure = () => {
    const was = filter.dataset.folded;
    filter.dataset.folded = "false";
    filter.style.setProperty("--filter-room", `${filter.getBoundingClientRect().height}px`);
    if (was) filter.dataset.folded = was;
  };
  let box: HTMLElement | undefined;
  /** Where it sticks, in the window: with the foot of its room showing, and no more. */
  const stuckAt = () => parseFloat(getComputedStyle(filter).top) + (box ? edge(box) : 0);
  const read = () => fold(filter.getBoundingClientRect().top <= stuckAt() + 0.5);

  let width = -1;
  const resized = new ResizeObserver(() => {
    // Unfolded it is as tall as its words, which can grow in a window that stays as it is: a font that comes late.
    if (filter.clientWidth !== width || filter.dataset.folded === "false") {
      width = filter.clientWidth;
      box = scroller(filter);
      measure();
    }
    // Brought down on a narrow screen, and the screen turned: there is room for the words, and no button to take them up.
    if (isOpen() && !drawn()) open(false);
    read();
  });
  const press = (event: MouseEvent) => {
    const at = event.target as Element;
    if (button.contains(at)) return open(!isOpen());
    if (!at.closest('[data-part="filter-word"]')) return;
    const folded = filter.dataset.folded === "true";
    if (isOpen()) {
      // The words go away under the focus: it goes to the button, and the page stays where it is.
      button.focus({ preventScroll: true });
      open(false);
    }
    // Once the page has drawn the choice, and before the visitor sees it.
    if (folded) requestAnimationFrame(toStart);
  };
  /** The page brought to where the filter has just folded, so the first of what is left lies right under it. */
  const toStart = () => {
    filter.style.position = "static";
    const top = filter.getBoundingClientRect().top;
    filter.style.position = "";
    (box ?? window).scrollBy({ top: Math.ceil(top - stuckAt()) + 1, behavior: "instant" });
  };
  /** The button and the words it brings down. What stands at the other end of the line, as a view switch does, is outside them. */
  const within = (at: EventTarget | null) => button.contains(at as Node) || words.contains(at as Node);
  const outside = (event: Event) => {
    if (isOpen() && !within(event.target)) open(false);
  };
  const left = (event: FocusEvent) => {
    if (isOpen() && event.relatedTarget && !within(event.relatedTarget)) open(false);
  };
  /** Words going up can still take the focus for a moment, and would take it away with them: it goes to the button. */
  const entered = (event: FocusEvent) => {
    if (!isOpen() && drawn() && words.contains(event.target as Node)) button.focus({ preventScroll: true });
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !isOpen()) return;
    if (filter.contains(document.activeElement)) button.focus({ preventScroll: true });
    open(false);
  };

  box = scroller(filter);
  measure();
  read();
  resized.observe(filter);
  filter.addEventListener("click", press);
  filter.addEventListener("focusout", left);
  filter.addEventListener("focusin", entered);
  // Any box that scrolls it, not the window alone.
  document.addEventListener("scroll", read, { passive: true, capture: true });
  window.addEventListener("resize", read);
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", escape);
  const detach = () => {
    resized.disconnect();
    filter.removeEventListener("click", press);
    filter.removeEventListener("focusout", left);
    filter.removeEventListener("focusin", entered);
    document.removeEventListener("scroll", read, { capture: true });
    window.removeEventListener("resize", read);
    document.removeEventListener("pointerdown", outside);
    document.removeEventListener("keydown", escape);
    open(false);
    delete filter.dataset.folded;
    if (marked[FOLDING] === detach) delete marked[FOLDING];
  };
  marked[FOLDING] = detach;
  return detach;
}

/**
 * Makes a filter drawn without a framework keep its own choice, and fold (attachFold): a word pressed is chosen, the word
 * chosen pressed again brings all back, and the filter tells the page with `tds:filter`, a bubbling event whose detail is
 * `{ value }`, empty for all. The page decides what it narrows. Returns the detach function; a filter already attached
 * keeps its one set of handlers, and gets the same detach back.
 */
export function attachFilter(filter: HTMLElement): () => void {
  const marked = filter as Marked;
  const already = marked[ATTACHED];
  if (already) return already;
  const press = (event: MouseEvent) => {
    const word = (event.target as Element).closest<HTMLElement>('[data-part="filter-word"]');
    if (!word) return;
    const all = [...filter.querySelectorAll<HTMLElement>('[data-part="filter-word"]')];
    const first = all[0]!;
    const chosen = word.getAttribute("aria-pressed") === "true" ? first : word;
    if (chosen.getAttribute("aria-pressed") === "true") return;
    for (const each of all) each.setAttribute("aria-pressed", String(each === chosen));
    filter.toggleAttribute("data-narrowed", chosen !== first);
    const shown = part<HTMLElement>(filter, "filter-chosen");
    shown.textContent = chosen.textContent;
    if (chosen.dataset.kind) shown.dataset.kind = chosen.dataset.kind;
    else delete shown.dataset.kind;
    if (chosen.dataset.count) shown.dataset.count = chosen.dataset.count;
    else delete shown.dataset.count;
    filter.dispatchEvent(new CustomEvent("tds:filter", { bubbles: true, detail: { value: chosen.dataset.value ?? "" } }));
  };
  filter.addEventListener("click", press);
  const unfold = attachFold(filter);
  const detach = () => {
    filter.removeEventListener("click", press);
    unfold();
    if (marked[ATTACHED] === detach) delete marked[ATTACHED];
  };
  marked[ATTACHED] = detach;
  return detach;
}
