/**
 * Claude Code's spinner: every `interval` ms, `onFrame` gets the frame after the one shown, starting from `from` and
 * going round. Under reduced motion it turns nothing, so the frame shown stays. Returns the stop.
 */
export function startSpinner({
  frames,
  interval,
  from,
  onFrame,
}: {
  frames: readonly string[];
  interval: number;
  from: string;
  onFrame: (frame: string) => void;
}): () => void {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  let at = Math.max(0, frames.indexOf(from));
  const timer = setInterval(() => {
    at = (at + 1) % frames.length;
    onFrame(frames[at]);
  }, interval);
  return () => clearInterval(timer);
}
