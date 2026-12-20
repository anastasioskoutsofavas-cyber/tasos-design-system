// Light and dark, with no browser: a stub page and a stub localStorage stand in for the real ones.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachThemeSwitch, setDark, THEME_KEY, THEME_SCRIPT } from "../src/index.js";

type Page = { dataset: Record<string, string>; setAttribute(name: string, value: string): void };

let root: Page;
let stored: Map<string, string>;

function stubStorage(throws = false) {
  stored = new Map();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => {
        if (throws) throw new Error("storage blocked");
        return stored.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (throws) throw new Error("storage blocked");
        stored.set(k, v);
      },
    },
  });
}

beforeEach(() => {
  root = {
    dataset: {},
    setAttribute(name, value) {
      if (name === "data-theme") this.dataset.theme = value;
    },
  };
  Object.assign(globalThis, { document: { documentElement: root } });
  stubStorage();
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "localStorage");
  Reflect.deleteProperty(globalThis, "MutationObserver");
});

/** A stub button that keeps its click listeners, as a page's would. */
function stubButton() {
  const clicks: (() => void)[] = [];
  const button = {
    setAttribute() {},
    addEventListener: (_type: string, f: () => void) => clicks.push(f),
    removeEventListener: (_type: string, f: () => void) => {
      if (clicks.includes(f)) clicks.splice(clicks.indexOf(f), 1);
    },
  };
  return { button: button as unknown as HTMLButtonElement, click: () => [...clicks].forEach((f) => f()), clicks };
}

describe("light and dark", () => {
  it("THEME_SCRIPT is today's text", () => {
    expect(THEME_KEY).toBe("theme");
    expect(THEME_SCRIPT).toBe(
      `(function(){try{if(localStorage.getItem("theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`,
    );
  });

  it("the script turns the page dark when dark is stored", () => {
    stored.set("theme", "dark");
    new Function(THEME_SCRIPT)();
    expect(root.dataset.theme).toBe("dark");
  });

  it("the script leaves the page light when nothing is stored, or storage throws", () => {
    new Function(THEME_SCRIPT)();
    expect(root.dataset.theme).toBeUndefined();
    stubStorage(true);
    expect(() => new Function(THEME_SCRIPT)()).not.toThrow();
    expect(root.dataset.theme).toBeUndefined();
  });

  it("setDark keeps the choice", () => {
    setDark(true);
    expect(root.dataset.theme).toBe("dark");
    expect(stored.get("theme")).toBe("dark");
    setDark(false);
    expect(root.dataset.theme).toBe("light");
    expect(stored.get("theme")).toBe("light");
  });

  it("setDark still turns the page when storage throws", () => {
    stubStorage(true);
    expect(() => setDark(true)).not.toThrow();
    expect(root.dataset.theme).toBe("dark");
  });

  it("attaching a switch twice keeps one: a click turns the page once, and one detach lets it go", () => {
    Object.assign(globalThis, { MutationObserver: class { observe() {} disconnect() {} } });
    const { button, click, clicks } = stubButton();
    const detach = attachThemeSwitch(button);
    expect(attachThemeSwitch(button)).toBe(detach);
    click();
    expect(root.dataset.theme).toBe("dark");
    detach();
    expect(clicks).toHaveLength(0);
    // Let go, it can be the switch again.
    attachThemeSwitch(button)();
    expect(clicks).toHaveLength(0);
  });

  it("a stale detach doesn't let go of the switch attached after it", () => {
    Object.assign(globalThis, { MutationObserver: class { observe() {} disconnect() {} } });
    const { button, clicks } = stubButton();
    const first = attachThemeSwitch(button);
    first();
    attachThemeSwitch(button);
    first();
    attachThemeSwitch(button);
    expect(clicks).toHaveLength(1);
  });

  it("two copies of the package on one page still attach a switch once", async () => {
    Object.assign(globalThis, { MutationObserver: class { observe() {} disconnect() {} } });
    const { button, click } = stubButton();
    vi.resetModules();
    const one = await import("../src/index.js");
    vi.resetModules();
    const two = await import("../src/index.js");
    expect(one.attachThemeSwitch).not.toBe(two.attachThemeSwitch);
    one.attachThemeSwitch(button);
    two.attachThemeSwitch(button);
    click();
    expect(root.dataset.theme).toBe("dark");
  });
});
