// Claude Code's spinner, with no browser: fake timers stand in for the clock, and a stub matchMedia for the
// visitor's reduced-motion setting.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSpinner } from "../src/index.js";

const frames = ["·", "+", "*", "✶", "*", "+"] as const;

function motion(reduce: boolean) {
  const matchMedia = (query: string) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" });
  Object.assign(globalThis, { matchMedia });
}

describe("the spinner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    motion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { matchMedia?: unknown }).matchMedia;
  });

  it("goes round the frames from the one shown", () => {
    const shown: string[] = [];
    startSpinner({ frames, interval: 120, from: "✶", onFrame: (f) => shown.push(f) });
    vi.advanceTimersByTime(119);
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(1 + 240);
    expect(shown).toEqual(["*", "+", "·"]);
  });

  it("under reduced motion it calls nothing", () => {
    motion(true);
    const onFrame = vi.fn();
    startSpinner({ frames, interval: 120, from: "✶", onFrame });
    vi.advanceTimersByTime(1200);
    expect(onFrame).not.toHaveBeenCalled();
  });

  it("stopping it stops the frames", () => {
    const onFrame = vi.fn();
    const stop = startSpinner({ frames, interval: 120, from: "✶", onFrame });
    vi.advanceTimersByTime(120);
    stop();
    vi.advanceTimersByTime(1200);
    expect(onFrame).toHaveBeenCalledTimes(1);
  });
});
