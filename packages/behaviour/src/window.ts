import { tokens } from "@tasos/tokens";

const W = tokens.terminal.window;

/** What a window is doing: open, folded up under its title bar, filling the screen, or closed into its tab. */
export type WindowMode = "open" | "folded" | "zoomed" | "closed";
/** A window's place: its top left corner, in px on the screen. */
export type Box = { left: number; top: number };
/** A window's size: whole character cells across and lines down. */
export type Size = { cols: number; rows: number };
/** A rectangle on the screen: the desk a window may move on, or the window's own. */
export type Desk = { left: number; top: number; width: number; height: number };
/** The edge or corner a window is resized by. */
export type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type WindowState = {
  mode: WindowMode;
  /** Where it has been put; null while it sits in the corner it starts in. */
  box: Box | null;
  size: Size;
  /** It is being dragged by its title bar. */
  moving: boolean;
  /** It is folding or unfolding, for as long as that takes. */
  folding: boolean;
  /** The page's script has it: from then on what is drawn follows `mode` alone. */
  started: boolean;
  /** How many times the visitor has changed its mode: the focus follows those, not a state put back. */
  moves: number;
};

/** What a window keeps between pages. */
export type SavedState = Pick<WindowState, "mode" | "box" | "size">;

export type WindowStore = {
  /** The state: the same object until something changes. */
  get(): WindowState;
  /** Calls `listener` after each change, until the function returned is called. */
  subscribe(listener: () => void): () => void;
  go(mode: WindowMode): void;
  /** Folds it up under its title bar where it stands, or unfolds it. */
  fold(): void;
  /** Fills the screen, or puts it back. */
  zoom(): void;
  /** Says where the window may sit from now on, and brings it there. */
  keepTo(desk: () => Desk): void;
  /**
   * Puts a saved state back. The focus stays where it is. On a page drawn on a server, restore once the page is
   * mounted: before, the browser's first drawing wouldn't match the server's.
   */
  restore(saved: SavedState): void;
  /**
   * A view calls it each time it has drawn the state: a window drawn off the desk is brought back onto it, and the
   * focus follows a mode the visitor chose, into the window's field when it opens or fills the screen and to its tab
   * when it closes. Folding it up leaves the focus on its light.
   */
  drawn(): void;
  /** Takes the window's pointer and keyboard, and its tab's click; the function returned lets them go. */
  attach(root: HTMLElement, tab?: HTMLElement | null): () => void;
};

/** A place moved the least it takes to keep the whole window on the desk; null when it can't fit. */
export function fitBox(box: Box, width: number, height: number, desk: Desk): Box | null {
  if (width > desk.width || height > desk.height - 0.5) return null;
  return clamp(box, width, height, desk);
}

const clamp = (box: Box, width: number, height: number, desk: Desk): Box => ({
  left: Math.min(Math.max(box.left, desk.left), desk.left + desk.width - width),
  top: Math.min(Math.max(box.top, desk.top), desk.top + desk.height - height),
});

/**
 * A window's size and place once `edge` has been pulled by `delta` from where it stood at `start`: whole cells `cell`
 * px wide, never fewer than the tokens allow nor more than the desk holds, the opposite edge where it was. `chrome` is
 * what the window is taller than its body by.
 */
export function resizeTo(
  edge: Edge,
  start: Desk,
  delta: { x: number; y: number },
  cell: number,
  chrome: number,
  desk: Desk,
): { size: Size; box: Box } {
  const wide = start.width + (edge.includes("e") ? delta.x : edge.includes("w") ? -delta.x : 0);
  const tall = start.height - chrome + (edge.includes("s") ? delta.y : edge.includes("n") ? -delta.y : 0);
  const within = (n: number, least: number, most: number) => Math.max(least, Math.min(most, Math.round(n)));
  const cols = within((wide - 2 * W.padX) / cell, W.min.cols, Math.floor((desk.width - 2 * W.padX) / cell));
  const rows = within(
    (tall - 2 * W.padY) / W.line,
    W.min.rows,
    Math.floor((desk.height - chrome - 2 * W.padY) / W.line),
  );
  const width = cols * cell + 2 * W.padX;
  const height = rows * W.line + 2 * W.padY + chrome;
  const box = {
    left: edge.includes("w") ? start.left + start.width - width : start.left,
    top: edge.includes("n") ? start.top + start.height - height : start.top,
  };
  return { size: { cols, rows }, box: clamp(box, width, height, desk) };
}

/** The whole screen, scrollbars aside. */
const screen = (): Desk => {
  const { clientWidth, clientHeight } = document.documentElement;
  return { left: 0, top: 0, width: clientWidth, height: clientHeight };
};

/** A phone's screen: the window is as wide as it allows, moves only up and down, and isn't resized. */
const narrow = () => matchMedia(`(max-width: ${tokens.terminal.wideFrom - 1}px)`).matches;

const rectOf = (el: Element): Desk => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};

const ATTACHED = Symbol.for("tasos.window");
type Marked = HTMLElement & { [ATTACHED]?: () => void };

/**
 * A window's state, and what the pointer and the keyboard do to it. A view draws the state and hears of each change;
 * the store writes nothing a view draws. `desk` is where the window may sit, asked for as it is needed: the screen, or
 * less of it where a page has a bar the window must stay under.
 */
export function createWindow(
  options: { mode?: WindowMode; size?: Size; box?: Box | null; desk?: () => Desk } = {},
): WindowStore {
  let desk = options.desk ?? screen;
  let state: WindowState = {
    mode: options.mode ?? "open",
    box: options.box ?? null,
    size: options.size ?? { cols: W.cols, rows: W.rows },
    moving: false,
    folding: false,
    started: false,
    moves: 0,
  };
  const listeners = new Set<() => void>();
  let root: HTMLElement | null = null;
  let rootTab: HTMLElement | null = null;
  // The last state a view said it had drawn.
  let last = state;
  let folding: ReturnType<typeof setTimeout> | undefined;
  // Whether its place, size or mode has been set since it was made: a phone then doesn't start it in its tab.
  let touched = false;

  function set(next: Partial<WindowState>) {
    if ((Object.keys(next) as (keyof WindowState)[]).every((k) => Object.is(next[k], state[k]))) return;
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  }

  /** A mode the visitor chose. */
  function go(mode: WindowMode, also: Partial<WindowState> = {}) {
    touched = true;
    if (mode !== state.mode) set({ ...also, mode, moves: state.moves + 1 });
  }

  function fold() {
    clearTimeout(folding);
    folding = setTimeout(() => set({ folding: false }), W.fold + 50);
    if (state.mode === "folded") return go("open", { folding: true });
    // Its title bar stays where it is, and the window rolls up under it.
    const at = root && state.mode === "open" && !state.box && !narrow() ? rectOf(root) : null;
    go("folded", { folding: true, ...(at ? { box: { left: at.left, top: at.top } } : {}) });
  }

  const zoom = () => go(state.mode === "zoomed" ? "open" : "zoomed");

  function fit() {
    if (!root || !state.box || state.mode === "zoomed" || state.mode === "closed") return;
    const { width, height } = rectOf(root);
    if (width === 0) return;
    const box = fitBox(state.box, width, height, desk());
    if (!box || box.left !== state.box.left || box.top !== state.box.top) set({ box });
  }

  function drawn() {
    if (!root) return;
    const before = last;
    last = state;
    if (state.moves !== before.moves) {
      if (state.mode === "closed") rootTab?.focus();
      else if (state.mode !== "folded") {
        const field = root.querySelector<HTMLElement>("textarea, input");
        // Its tab goes as it opens: with no field to type in, the focus it held goes to the window's first light.
        (field ?? (before.mode === "closed" ? root.querySelector<HTMLElement>("button") : null))?.focus();
      }
    }
    fit();
  }

  function attach(el: HTMLElement, tab?: HTMLElement | null): () => void {
    const marked = el as Marked;
    const already = marked[ATTACHED];
    if (already) return already;
    root = el;
    rootTab = tab ?? null;
    const part = (name: string) => el.querySelector<HTMLElement>(`:scope > [data-part="window-${name}"]`);
    const bar = part("bar");
    const off = new AbortController();
    const on = { signal: off.signal };

    /**
     * Follows the pointer that pressed `held` until it is let go, or the system takes it away (a call, a gesture, the
     * element gone): then too it ends there.
     */
    let letGo: (() => void) | undefined;
    function follow(held: HTMLElement, e: PointerEvent, move: (e: PointerEvent) => void, done?: () => void) {
      letGo?.();
      const hold = new AbortController();
      const its = { signal: hold.signal };
      const mine = (then: (e: PointerEvent) => void) => (ev: PointerEvent) => {
        if (ev.pointerId === e.pointerId) then(ev);
      };
      const end = () => {
        if (hold.signal.aborted) return;
        hold.abort();
        letGo = undefined;
        done?.();
      };
      letGo = end;
      held.setPointerCapture(e.pointerId);
      held.addEventListener("pointermove", mine(move), its);
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
        held.addEventListener(type, mine(end), its);
    }

    const control = (target: EventTarget | null) =>
      target instanceof Element && target.closest("button, a, input, select, textarea") !== null;

    bar?.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || state.mode === "zoomed" || control(e.target)) return;
        const start = rectOf(el);
        const d = desk();
        const upright = narrow();
        set({ moving: true });
        follow(
          bar,
          e,
          (ev) => {
            const to = { left: start.left + ev.clientX - e.clientX, top: start.top + ev.clientY - e.clientY };
            const box = clamp(to, start.width, start.height, d);
            touched = true;
            set({ box: upright ? { ...box, left: start.left } : box });
          },
          () => set({ moving: false }),
        );
      },
      on,
    );
    bar?.addEventListener("dblclick", (e) => !control(e.target) && zoom(), on);

    for (const grip of el.querySelectorAll<HTMLElement>(':scope > [data-part="window-grip"]')) {
      grip.addEventListener(
        "pointerdown",
        (e) => {
          const body = part("body");
          if (e.button !== 0 || state.mode !== "open" || narrow() || !body) return;
          e.preventDefault();
          const start = rectOf(el);
          const cell = (part("cell")?.getBoundingClientRect().width || 70) / 10;
          const chrome = start.height - rectOf(body).height;
          const d = desk();
          follow(grip, e, (ev) => {
            const delta = { x: ev.clientX - e.clientX, y: ev.clientY - e.clientY };
            touched = true;
            set(resizeTo(grip.dataset.grip as Edge, start, delta, cell, chrome, d));
          });
        },
        on,
      );
    }

    const does: Record<string, () => void> = { close: () => go("closed"), minimise: fold, zoom };
    bar?.addEventListener(
      "click",
      (e) => {
        const light = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-light]") : null;
        if (light) does[light.dataset.light ?? ""]?.();
      },
      on,
    );
    tab?.addEventListener("click", () => go("open"), on);
    addEventListener("resize", fit, on);
    // What it holds can make it taller, as an answer does on a phone: it moves up, so its end stays on the screen.
    const grown = new ResizeObserver(fit);
    grown.observe(el);

    // Full screen: the page behind keeps still, and Esc puts the window back, unless what is in it took the key.
    addEventListener(
      "keydown",
      (e) => {
        // An input method's own Esc, which ends its words, isn't the window's.
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape" && !e.defaultPrevented && state.mode === "zoomed") go("open");
      },
      on,
    );
    const html = document.documentElement;
    let was: string | null = null;
    const still = () => {
      if (state.mode === "zoomed" && was === null) {
        was = html.style.overflow;
        html.style.overflow = "hidden";
      } else if (state.mode !== "zoomed" && was !== null) {
        html.style.overflow = was;
        was = null;
      }
    };
    listeners.add(still);
    still();

    // A window that starts in its tab on a phone does so once, unless a saved state or the visitor said otherwise.
    const start = !state.started && !touched && el.dataset.start === "tab" && narrow();
    set({ started: true, ...(start ? { mode: "closed" as const } : {}) });

    const detach = () => {
      letGo?.();
      off.abort();
      grown.disconnect();
      listeners.delete(still);
      if (was !== null) html.style.overflow = was;
      if (root === el) root = rootTab = null;
      if (marked[ATTACHED] === detach) delete marked[ATTACHED];
    };
    marked[ATTACHED] = detach;
    return detach;
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    go: (mode) => go(mode),
    fold,
    zoom,
    keepTo(next) {
      desk = next;
      fit();
    },
    restore({ mode, box, size }) {
      touched = true;
      set({ mode, box, size });
    },
    drawn,
    attach,
  };
}

const STORE = Symbol.for("tasos.window.store");

/**
 * The store of a window a server drew: made from what the page says it is, and drawn into the page's own elements from
 * then on. Each change is told to the page as `tds:window`, a bubbling event whose detail is the state. A window has
 * one store: asking again returns it, kept to the desk given, if one is.
 */
export function drawWindow(root: HTMLElement, options: { desk?: () => Desk } = {}): WindowStore {
  const marked = root as HTMLElement & { [STORE]?: WindowStore };
  const already = marked[STORE];
  if (already) {
    if (options.desk) already.keepTo(options.desk);
    return already;
  }
  const next = root.nextElementSibling;
  const tab = next instanceof HTMLElement && next.dataset.part === "window-tab" ? next : null;
  const store = (marked[STORE] = createWindow({
    ...options,
    mode: root.dataset.mode as WindowMode,
    size: { cols: Number(root.style.getPropertyValue("--cols")), rows: Number(root.style.getPropertyValue("--rows")) },
  }));
  const light = (name: string) => root.querySelector(`:scope > [data-part="window-bar"] [data-light="${name}"]`);
  const draw = () => {
    const { mode, box, size, moving, folding } = store.get();
    root.dataset.mode = mode;
    root.hidden = mode === "closed";
    root.toggleAttribute("data-moving", moving);
    root.toggleAttribute("data-anim", folding);
    delete root.dataset.start;
    root.style.setProperty("--cols", String(size.cols));
    root.style.setProperty("--rows", String(size.rows));
    const put = mode === "zoomed" ? null : box;
    root.toggleAttribute("data-placed", put !== null);
    root.style.left = put ? `${put.left}px` : "";
    root.style.top = put ? `${put.top}px` : "";
    root.style.right = root.style.bottom = put ? "auto" : "";
    light("minimise")?.setAttribute("aria-label", mode === "folded" ? "Unfold" : "Minimise");
    light("zoom")?.setAttribute("aria-label", mode === "zoomed" ? "Exit full screen" : "Full screen");
    if (tab) {
      tab.hidden = mode !== "closed";
      delete tab.dataset.start;
    }
    store.drawn();
    root.dispatchEvent(new CustomEvent("tds:window", { bubbles: true, detail: store.get() }));
  };
  store.subscribe(draw);
  store.attach(root, tab);
  return store;
}
