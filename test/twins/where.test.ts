// Every component's own rules weigh nothing, so a caller's class wins whatever order the stylesheets load in: Next
// can put a package's CSS after the page's own, and a later rule of equal weight would win.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { astroStyles, onlyItsVisit, selectors, visitedInside, weightless } from "./css.js";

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

  it("calls a selector weightless only when all of it is one :where(), and at most one pseudo-element after it", () => {
    expect(weightless(":where(.a:hover svg)")).toBe(true);
    expect(weightless(":where(.a):hover")).toBe(false);
    expect(weightless(':where(.a) :where([data-theme="dark"])')).toBe(false);
    expect(weightless(":global(:root) :where(.a)")).toBe(false);
    expect(weightless(".a")).toBe(false);
    // A pseudo-element after it adds nothing a caller's own ::before rule doesn't add too; one only, straight after.
    expect(weightless(":where(.a)::before")).toBe(true);
    expect(weightless(":where(.a) ::before")).toBe(false);
    expect(weightless(".a::before")).toBe(false);
    expect(weightless(":where(.a)::before::after")).toBe(false);
  });
});

describe("a visited link's rule", () => {
  it("is one :where() with :visited after it, the one state that may weigh a class", () => {
    expect(onlyItsVisit(":where(a.name:not(:hover, :focus-visible)):visited")).toBe(true);
    expect(onlyItsVisit(":where(a.name):visited")).toBe(true);
    expect(onlyItsVisit(":where(a.name):hover")).toBe(false);
    expect(onlyItsVisit(":where(a.name):visited:hover")).toBe(false);
    expect(onlyItsVisit(".name:visited")).toBe(false);
    expect(onlyItsVisit(":where(a.name) :where(b):visited")).toBe(false);
  });

  it("finds :visited inside a functional pseudo-class, and only there", () => {
    expect(visitedInside(":where(a.name:visited)")).toBe(true);
    expect(visitedInside(":where(a.name):is(:visited)")).toBe(true);
    expect(visitedInside(":where(a.name):visited")).toBe(false);
    expect(visitedInside(":where(a.name:not(:hover)):visited")).toBe(false);
  });
});

// WebKit never matches :visited inside a functional pseudo-class but :not (Source/WebCore/css/SelectorChecker.cpp, the
// Visited case: "Inside functional pseudo class except for :not, :visited never matches"), :where() and :is()
// included. Written there, a visited link keeps its unvisited look in Safari and every iOS browser.
describe("every component keeps :visited where Safari sees it", () => {
  const sheets = [
    ...files("packages/react/src", ".module.css").map((f) => [f, readFileSync(join(root, f), "utf8")]),
    ...files("packages/astro/src", ".astro").map((f) => [f, astroStyles(readFileSync(join(root, f), "utf8"))]),
  ];

  it.each(sheets)("%s", (_, css) => {
    expect(selectors(css).filter(visitedInside)).toEqual([]);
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
    expect(selectors(css).length).toBeGreaterThan(0);
    // But a visited link's: :visited can't sit inside the :where() (above), so that rule weighs a class.
    expect(selectors(css).filter((s) => !weightless(s) && !onlyItsVisit(s))).toEqual([]);
  });
});

describe("Astro adds nothing to an atom's rules", () => {
  // A scoped style would get Astro's attribute on every rule, which weighs as much as a class: a site's rule for an
  // element would lose to the Astro atom and win over the React one. Global, the rules weigh nothing, as in React, and
  // their class names are the system's own, so they meet no site's.
  const astro = files("packages/astro/src", ".astro").map((f) => [f, readFileSync(join(root, f), "utf8")]);

  it.each(astro)("%s keeps its style global, under class names the system's own", (_, source) => {
    expect([...source.matchAll(/<style([^>]*)>/g)].map((m) => m[1].trim())).toEqual(["is:global"]);
    const classes = selectors(astroStyles(source)).flatMap((s) => [...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.filter((c) => !c.startsWith("tds-"))).toEqual([]);
  });
});
