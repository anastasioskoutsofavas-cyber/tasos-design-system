// How far you've read, as less says it, with no browser: lessStatus's sums, and what watchReading listens to, with a
// stub window, page, ResizeObserver and frame clock standing in for the browser's.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lessStatus, watchReading } from "../src/index.js";

describe("less's place in the page", () => {
  // top: how far the page is scrolled; view: the window's height; height: the page's.
  it("says nothing at the top, where the shell is back", () => {
    expect(lessStatus(0, 900, 4000)).toBeNull();
    expect(lessStatus(-20, 900, 4000)).toBeNull();
  });

  it("gives how far you've read once you scroll, as less does: the bottom of the screen through the page", () => {
    expect(lessStatus(1, 900, 4000)).toBe("22%");
    expect(lessStatus(780, 900, 4000)).toBe("42%");
    expect(lessStatus(2100, 900, 4000)).toBe("75%");
  });

  it("says (END) at the end, as less does", () => {
    expect(lessStatus(3100, 900, 4000)).toBe("(END)");
    // Scrolled to a fraction of a pixel short of the end, as a zoomed browser can be.
    expect(lessStatus(3099.5, 900, 4000)).toBe("(END)");
  });

  it("never says 100% short of the end", () => {
    expect(lessStatus(3060, 900, 4000)).toBe("99%");
  });

  it("says nothing on a page that fits the window: there is nothing to read through", () => {
    expect(lessStatus(0, 900, 900)).toBeNull();
    expect(lessStatus(0, 900, 600)).toBeNull();
  });
});

describe("watching how far you've read", () => {
  type Box = { width: number; height: number };
  type Entry = { target: object; contentRect: Box };

  let observers: Observer[];
  let frames: Map<number, () => void>;
  let listening: Map<string, Set<unknown>>;
  let page: { scrollY: number; innerHeight: number };
  const title = { name: "title" };
  const body = { name: "body" };

  class Observer {
    readonly targets = new Set<object>();
    constructor(readonly call: (entries: Entry[]) => void) {
      observers.push(this);
    }
    observe(target: object) {
      this.targets.add(target);
    }
    unobserve(target: object) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
    }
  }

  /** The browser resizes `target`: every observer watching it hears. */
  const resize = (target: object, box: Box) => {
    for (const o of observers) if (o.targets.has(target)) o.call([{ target, contentRect: box }]);
  };
  /** The next frame: every read asked for runs. */
  const tick = () => {
    const due = [...frames.values()];
    frames.clear();
    for (const run of due) run();
  };
  const scrolls = () => listening.get("scroll")?.size ?? 0;
  const watched = (target: object) => observers.some((o) => o.targets.has(target));
  const scroll = (top: number) => {
    page.scrollY = top;
    for (const fn of listening.get("scroll") ?? []) (fn as () => void)();
  };

  beforeEach(() => {
    observers = [];
    frames = new Map();
    listening = new Map();
    let id = 0;
    page = { scrollY: 0, innerHeight: 900 };
    vi.stubGlobal("window", {
      get scrollY() {
        return page.scrollY;
      },
      get innerHeight() {
        return page.innerHeight;
      },
      addEventListener: (type: string, fn: unknown) => {
        if (!listening.has(type)) listening.set(type, new Set());
        listening.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: unknown) => listening.get(type)?.delete(fn),
    });
    vi.stubGlobal("document", { body, documentElement: { scrollHeight: 4000 } });
    vi.stubGlobal("ResizeObserver", Observer);
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => {
      frames.set(++id, run);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("listens only to the title's own size while the title isn't drawn", () => {
    const show = vi.fn();
    watchReading(title as unknown as Element, show);
    expect(watched(title)).toBe(true);
    expect(watched(body)).toBe(false);
    expect(scrolls()).toBe(0);
    scroll(780);
    tick();
    expect(show).not.toHaveBeenCalled();
  });

  it("once the title is drawn, says how far you've read, reading once a frame however many scrolls come", () => {
    const show = vi.fn();
    watchReading(title as unknown as Element, show);
    resize(title, { width: 200, height: 18 });
    // Nothing starts inside the browser's size watching: a body watched from there would be left unreported that
    // frame, and the browser would report the loop as an error. It starts on the next frame.
    expect(scrolls()).toBe(0);
    expect(watched(body)).toBe(false);
    tick();
    expect(scrolls()).toBe(1);
    expect(watched(body)).toBe(true);
    expect(show).toHaveBeenLastCalledWith(null);
    scroll(100);
    scroll(400);
    scroll(780);
    expect(frames.size).toBe(1);
    tick();
    expect(show).toHaveBeenCalledTimes(2);
    expect(show).toHaveBeenLastCalledWith("42%");
    // The page grows as its pictures come in: read again.
    resize(body, { width: 1000, height: 5000 });
    tick();
    expect(show).toHaveBeenCalledTimes(3);
  });

  it("stops following the page when the title is hidden again, and its words stay as they were", () => {
    const show = vi.fn();
    watchReading(title as unknown as Element, show);
    resize(title, { width: 200, height: 18 });
    tick();
    resize(title, { width: 0, height: 0 });
    tick();
    expect(scrolls()).toBe(0);
    expect(watched(body)).toBe(false);
    expect(watched(title)).toBe(true);
    const calls = show.mock.calls.length;
    scroll(2100);
    tick();
    expect(show).toHaveBeenCalledTimes(calls);
    // Shown again, it says how far you've read now.
    resize(title, { width: 200, height: 18 });
    tick();
    expect(show).toHaveBeenLastCalledWith("75%");
  });

  it("lets go of everything when stopped, and a read already asked for never comes", () => {
    const show = vi.fn();
    const stop = watchReading(title as unknown as Element, show);
    resize(title, { width: 200, height: 18 });
    stop();
    expect(scrolls()).toBe(0);
    expect(listening.get("resize")?.size ?? 0).toBe(0);
    expect(watched(title) || watched(body)).toBe(false);
    expect(frames.size).toBe(0);
    tick();
    expect(show).not.toHaveBeenCalled();
  });
});
