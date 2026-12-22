// A window's state and its sums: its modes, its place on the desk, and its size in whole cells. What the pointer and
// the keyboard do to it needs a page, so attach is tested in real browsers (test/twins/window.spec.ts).
import { tokens } from "@tasos/tokens";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWindow, fitBox, resizeTo } from "../src/index.js";

const W = tokens.terminal.window;
const desk = { left: 0, top: 60, width: 1000, height: 700 };

describe("a window's place on the desk", () => {
  it("stays where it is when all of it is on the desk", () => {
    expect(fitBox({ left: 100, top: 200 }, 400, 300, desk)).toEqual({ left: 100, top: 200 });
  });

  it("is moved the least it takes to bring all of it back, over any edge", () => {
    expect(fitBox({ left: -50, top: 200 }, 400, 300, desk)).toEqual({ left: 0, top: 200 });
    expect(fitBox({ left: 900, top: 200 }, 400, 300, desk)).toEqual({ left: 600, top: 200 });
    expect(fitBox({ left: 100, top: 10 }, 400, 300, desk)).toEqual({ left: 100, top: 60 });
    expect(fitBox({ left: 100, top: 900 }, 400, 300, desk)).toEqual({ left: 100, top: 460 });
  });

  it("is null, back to its corner, when it is wider or taller than the desk", () => {
    expect(fitBox({ left: 0, top: 60 }, 1001, 300, desk)).toBeNull();
    expect(fitBox({ left: 0, top: 60 }, 400, 701, desk)).toBeNull();
  });
});

describe("a window resized by an edge", () => {
  const cell = 7;
  const chrome = W.bar;
  // 40 cells by 10 lines, in the middle of the desk.
  const start = { left: 300, top: 300, width: 40 * cell + 2 * W.padX, height: 10 * W.line + 2 * W.padY + chrome };
  const to = (edge: Parameters<typeof resizeTo>[0], x: number, y: number) =>
    resizeTo(edge, start, { x, y }, cell, chrome, desk);

  it("snaps to whole cells and lines", () => {
    expect(to("se", 3 * cell + 2, 2 * W.line - 3).size).toEqual({ cols: 43, rows: 12 });
    expect(to("e", 2, 0).size).toEqual({ cols: 40, rows: 10 });
  });

  it("keeps the opposite edge where it is", () => {
    expect(to("se", 5 * cell, 2 * W.line).box).toEqual({ left: 300, top: 300 });
    expect(to("nw", -5 * cell, -2 * W.line)).toEqual({
      size: { cols: 45, rows: 12 },
      box: { left: 300 - 5 * cell, top: 300 - 2 * W.line },
    });
  });

  it("changes only the side it is held by", () => {
    expect(to("e", 5 * cell, 5 * W.line).size).toEqual({ cols: 45, rows: 10 });
    expect(to("n", 5 * cell, -W.line).size).toEqual({ cols: 40, rows: 11 });
  });

  it("is never smaller than the least it may be, nor bigger than the desk", () => {
    expect(to("se", -5000, -5000).size).toEqual(W.min);
    const most = to("se", 5000, 5000);
    expect(most.size).toEqual({
      cols: Math.floor((desk.width - 2 * W.padX) / cell),
      rows: Math.floor((desk.height - chrome - 2 * W.padY) / W.line),
    });
    // Too wide for where it stood, it is moved back onto the desk.
    expect(most.box.left + most.size.cols * cell + 2 * W.padX).toBeLessThanOrEqual(desk.width);
  });
});

describe("a window's store", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("starts open, in its corner, at the size the tokens give, or as it is told", () => {
    expect(createWindow().get()).toMatchObject({ mode: "open", box: null, size: { cols: W.cols, rows: W.rows }, moving: false });
    expect(createWindow({ mode: "folded", size: { cols: 40, rows: 9 } }).get()).toMatchObject({
      mode: "folded",
      size: { cols: 40, rows: 9 },
    });
  });

  it("gives the same state until something changes, and tells whoever listens once a change", () => {
    const store = createWindow();
    const heard = vi.fn();
    const stop = store.subscribe(heard);
    const before = store.get();
    expect(store.get()).toBe(before);
    store.go("open");
    expect(heard).not.toHaveBeenCalled();
    expect(store.get()).toBe(before);
    store.go("closed");
    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.get()).not.toBe(before);
    stop();
    store.go("open");
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("folds and unfolds, and says so for as long as the fold takes, even when it is turned back halfway", () => {
    const store = createWindow();
    store.fold();
    expect(store.get()).toMatchObject({ mode: "folded", folding: true });
    vi.advanceTimersByTime(W.fold / 2);
    store.fold();
    expect(store.get()).toMatchObject({ mode: "open", folding: true });
    // The first fold's end doesn't cut the second one short.
    vi.advanceTimersByTime(W.fold);
    expect(store.get().folding).toBe(true);
    vi.advanceTimersByTime(W.fold);
    expect(store.get().folding).toBe(false);
  });

  it("fills the screen and goes back, from open or folded", () => {
    const store = createWindow({ mode: "folded" });
    store.zoom();
    expect(store.get().mode).toBe("zoomed");
    store.zoom();
    expect(store.get().mode).toBe("open");
  });

  it("counts the visitor's moves, for the focus to follow, but not a state put back", () => {
    const store = createWindow();
    store.restore({ mode: "closed", box: { left: 5, top: 80 }, size: { cols: 50, rows: 10 } });
    expect(store.get()).toMatchObject({ mode: "closed", box: { left: 5, top: 80 }, size: { cols: 50, rows: 10 }, moves: 0 });
    store.go("open");
    expect(store.get().moves).toBe(1);
  });
});
