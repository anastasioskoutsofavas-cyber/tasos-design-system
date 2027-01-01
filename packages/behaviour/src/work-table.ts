import { cardPlaces, type CardSize } from "./masonry.js";

const CARD = '[data-part="work-item"]';

/** Where a table keeps its detach: on the table itself, under a symbol every copy of this package knows. */
const ATTACHED = Symbol.for("tasos.work-table");
type Marked = HTMLElement & { [ATTACHED]?: () => void };

/** A time from the tokens' stylesheet, in ms: none where the visitor asks for less motion. */
function time(value: string): number {
  const n = parseFloat(value) || 0;
  return value.trim().endsWith("ms") ? n : n * 1000;
}

/**
 * Makes a work table's pieces glide: when the table is narrowed, or the window gives it another number of columns, each
 * piece moves from where it was to where it lies now (`--motion-page`), and one that wasn't there fades in. Nothing
 * moves on the way from rows to cards, or where the visitor asks for less motion. Returns the detach function; a table
 * already attached keeps its one set of watchers, and gets the same detach back.
 */
export function attachGlide(table: HTMLElement): () => void {
  const marked = table as Marked;
  const already = marked[ATTACHED];
  if (already) return already;
  let last: { columns: number; cards: boolean; at: Map<Element, [x: number, y: number]> } | undefined;
  const settle = (narrowed: boolean) => {
    const at = new Map<Element, [number, number]>();
    for (const card of table.querySelectorAll<HTMLElement>(CARD)) if (!card.hidden) at.set(card, [card.offsetLeft, card.offsetTop]);
    const grid = getComputedStyle(table.querySelector<HTMLElement>('[data-part="work-table-cards"]')!);
    const columns = grid.gridTemplateColumns.split(" ").length;
    const cards = grid.display === "grid";
    const before = last;
    last = { columns, cards, at };
    if (!before || before.cards !== cards || (!narrowed && before.columns === columns)) return;
    const root = getComputedStyle(document.documentElement);
    const duration = time(root.getPropertyValue("--motion-page"));
    if (!duration) return;
    const easing = root.getPropertyValue("--motion-ease").trim() || "ease";
    for (const [card, [x, y]] of at) {
      const from = before.at.get(card);
      if (!from) {
        card.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing });
      } else if (from[0] !== x || from[1] !== y) {
        // From where it is drawn now, part of the way through another glide or not.
        const now = new DOMMatrix(getComputedStyle(card).transform);
        card.animate([{ transform: `translate(${from[0] - x + now.e}px, ${from[1] - y + now.f}px)` }, { transform: "none" }], { duration, easing });
      }
    }
  };
  settle(false);
  // The browser tells of a change to the page before it draws it, so no piece is seen in its new place first.
  const changed = new MutationObserver(() => settle(true));
  changed.observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"] });
  const resized = new ResizeObserver(() => settle(false));
  resized.observe(table);
  const detach = () => {
    changed.disconnect();
    resized.disconnect();
    if (marked[ATTACHED] === detach) delete marked[ATTACHED];
  };
  marked[ATTACHED] = detach;
  return detach;
}

/**
 * Narrows a work table drawn without a framework to the pieces `keep` says yes to: the others are hidden, the ones left
 * are laid anew with no gap, and a group with nothing left is hidden with its name. Returns how many are left. (In React,
 * give the table fewer `items` instead.)
 */
export function narrowTable(table: HTMLElement, keep: (piece: HTMLElement) => boolean): number {
  const all = [...table.querySelectorAll<HTMLElement>(CARD)];
  const kept = all.filter(keep);
  for (const piece of all) piece.hidden = !kept.includes(piece);
  const sizes = kept.map((piece) => piece.dataset.size?.split(" ").map(Number) as unknown as CardSize | undefined);
  cardPlaces(sizes).forEach((place, i) => {
    for (const [name, value] of Object.entries(place)) kept[i]!.style.setProperty(name, value);
  });
  for (const list of table.querySelectorAll<HTMLElement>('[data-part="work-list"]')) {
    list.hidden = !kept.some((piece) => list.contains(piece));
    const name = list.previousElementSibling as HTMLElement | null;
    if (name?.dataset.part === "work-table-group") name.hidden = list.hidden;
  }
  return kept.length;
}
