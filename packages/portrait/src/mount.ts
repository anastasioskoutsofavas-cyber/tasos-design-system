/*
 * Starts a portrait without holding its page up: once the page is idle, the letters are worked out in short steps with a
 * pause between each, so a slow phone can paint in between, and only then is anything drawn. Every component starts here.
 */
import { createWordPortrait, preparePortrait, type Portrait, type PortraitOptions } from "./engine.js";

export type MountOptions = PortraitOptions & {
  /** A selector: the closest element round the canvas that matches listens for the pointer, in place of `pointerTarget`. */
  within?: string;
};

/** What a portrait's canvas is called where it is given no name: a picture must have one. */
export const DEFAULT_LABEL = "A portrait drawn in words";

/** Stops the portrait. Its `set` changes one that is running, or about to, without starting it again. */
export type Mounted = (() => void) & {
  /** What isn't named stays as it is. What it is `within` is looked for again each time, as the page round it may be new. */
  set: (change: Pick<MountOptions, "light" | "turn" | "roll" | "within">) => void;
};

/**
 * Where a canvas keeps what stops its portrait: under a symbol from the global registry, so every copy of this package
 * on a page (two bundles can each carry one) sees it, and a canvas has one portrait at a time.
 */
const MOUNTED = Symbol.for("tasos.word-portrait");
type Marked = HTMLCanvasElement & { [MOUNTED]?: () => void };

const pause = () => new Promise<void>((next) => setTimeout(next, 0));

/** What listens for the pointer. A selector that isn't one is said in the console, and the canvas listens. */
function listener(canvas: HTMLCanvasElement, { within, pointerTarget }: MountOptions): HTMLElement {
  try {
    const round = within ? canvas.closest<HTMLElement>(within) : null;
    if (round) return round;
  } catch {
    console.error(`word-portrait: "${within}" isn't a selector, so the portrait listens for the pointer itself`);
  }
  return pointerTarget ?? canvas;
}

/**
 * Starts a portrait once the page is idle, in place of any the canvas has. The function it returns stops it, whether or
 * not it has drawn yet. If it can't start (no words, an empty grid or one whose rows differ), it says why in the console and draws
 * nothing, so a picture of it at rest stays.
 */
export function mountPortrait(canvas: HTMLCanvasElement, options: MountOptions): Mounted {
  (canvas as Marked)[MOUNTED]?.();
  let now = options;
  let portrait: Portrait | undefined;
  let gone = false;
  const start = async () => {
    try {
      const prepared = await preparePortrait(now.grid, now.words, pause, () => gone, now.shape);
      if (prepared && !gone) portrait = createWordPortrait(canvas, { ...now, pointerTarget: listener(canvas, now), prepared });
    } catch (e) {
      console.error("word-portrait: the portrait couldn't start.", e);
    }
  };
  const begin = () => void start();
  // Safari has no idle callback: there, a moment after.
  const idle = "requestIdleCallback" in window;
  const id = idle ? window.requestIdleCallback(begin, { timeout: 1500 }) : setTimeout(begin, 200);
  const stop = () => {
    gone = true;
    if (idle) window.cancelIdleCallback(id as number);
    else clearTimeout(id);
    portrait?.destroy();
    if ((canvas as Marked)[MOUNTED] === stop) delete (canvas as Marked)[MOUNTED];
  };
  (canvas as Marked)[MOUNTED] = stop;
  return Object.assign(stop, {
    set(change: Parameters<Mounted["set"]>[0]) {
      now = { ...now, ...change };
      portrait?.set({ light: now.light, turn: now.turn, roll: now.roll, pointerTarget: listener(canvas, now) });
    },
  });
}
