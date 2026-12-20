/**
 * Where a switch keeps its detach: on the group itself, under a symbol from the global registry, so every copy of
 * this package on a page sees the same mark.
 */
const ATTACHED = Symbol.for("tasos.view-switch");
type Marked = HTMLElement & { [ATTACHED]?: () => void };

/**
 * Makes a group of views a view switch, for a page with no framework to keep the view: a click on a view (or Space,
 * or Enter, as the view is a button) presses it and lifts the others, and the group tells the page with `tds:view`, a
 * bubbling event whose detail is `{ value }`. The page decides what the view changes. Only the group's own views
 * count: a switch inside it keeps to itself. Returns the detach function; a group already attached keeps its one set
 * of handlers, and gets the same detach back.
 */
export function attachViewSwitch(group: HTMLElement): () => void {
  const marked = group as Marked;
  const already = marked[ATTACHED];
  if (already) return already;
  const views = () => group.querySelectorAll<HTMLElement>(':scope > [data-part="view-switch-view"]');
  const press = (event: Event) => {
    const view = (event.target as Element).closest<HTMLElement>('[data-part="view-switch-view"]');
    if (!view || view.parentElement !== group) return;
    for (const each of views()) each.setAttribute("aria-pressed", String(each === view));
    group.dispatchEvent(new CustomEvent("tds:view", { bubbles: true, detail: { value: view.dataset.view } }));
  };
  group.addEventListener("click", press);
  const detach = () => {
    group.removeEventListener("click", press);
    if (marked[ATTACHED] === detach) delete marked[ATTACHED];
  };
  marked[ATTACHED] = detach;
  return detach;
}
