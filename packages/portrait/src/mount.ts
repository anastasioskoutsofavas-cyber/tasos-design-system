/*
 * Starts a portrait without holding its page up: once the page is idle, the letters are worked out in short steps with a
 * pause between each, so a slow phone can paint in between, and only then is anything drawn. Every component starts here.
 */
import { createWordPortrait, preparePortrait, type Portrait, type PortraitOptions } from "./engine.js";

const pause = () => new Promise<void>((next) => setTimeout(next, 0));

/** Starts a portrait once the page is idle. The function it returns stops it, whether or not it has drawn yet. */
export function mountPortrait(canvas: HTMLCanvasElement, options: PortraitOptions): () => void {
  let portrait: Portrait | undefined;
  let gone = false;
  const start = async () => {
    const prepared = await preparePortrait(options.grid, options.words, pause, () => gone);
    if (prepared && !gone) portrait = createWordPortrait(canvas, { ...options, prepared });
  };
  const begin = () => void start();
  // Safari has no idle callback: there, a moment after.
  const idle = "requestIdleCallback" in window;
  const id = idle ? window.requestIdleCallback(begin, { timeout: 1500 }) : setTimeout(begin, 200);
  return () => {
    gone = true;
    if (idle) window.cancelIdleCallback(id as number);
    else clearTimeout(id);
    portrait?.destroy();
  };
}
