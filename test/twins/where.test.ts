// Every component's own rules weigh nothing, so a caller's class wins whatever order the stylesheets load in: Next
// can put a package's CSS after the page's own, and a later rule of equal weight would win.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { astroStyles, selectors, weightless } from "./css.js";

const root = join(import.meta.dirname, "..", "..");
const files = (dir: string, ext: string) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith(ext))
    .map((f) => join(dir, f));

describe("reading a stylesheet", () => {
  it("finds every style rule's selectors, in @media too, but not a @keyframes' steps", () => {
    const css = "/* a, b */ :where(.a), :where(.b:is(x, y)) { color: red; } @media (pointer: coarse) { :where(.c) { width: 1ch; } } @keyframes k { 50% { opacity: 0; } }";
    expect(selectors(css)).toEqual([":where(.a)", ":where(.b:is(x, y))", ":where(.c)"]);
  });

  it("calls a selector weightless only when all of it is one :where()", () => {
    expect(weightless(":where(.a:hover svg)")).toBe(true);
    expect(weightless(":where(.a):hover")).toBe(false);
    expect(weightless(':where(.a) :where([data-theme="dark"])')).toBe(false);
    expect(weightless(":global(:root) :where(.a)")).toBe(false);
    expect(weightless(".a")).toBe(false);
  });
});

describe("every component's own rule weighs nothing", () => {
  const sheets = [
    ...files("packages/react/src", ".module.css").map((f) => [f, readFileSync(join(root, f), "utf8")]),
    ...files("packages/astro/src", ".astro").map((f) => [f, astroStyles(readFileSync(join(root, f), "utf8"))]),
  ];

  it("has components to check", () => {
    expect(sheets.length).toBeGreaterThan(0);
  });

  it.each(sheets)("%s", (_, css) => {
    expect(selectors(css).filter((s) => !weightless(s))).toEqual([]);
  });
});
