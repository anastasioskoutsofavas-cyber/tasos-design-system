// Every component's layout rules weigh two element names, and its looks nothing. A caller's class wins over both
// whatever order the stylesheets load in (Next can put a package's CSS after the page's own, and a later rule of equal
// weight would win), while a page's reset for an element, which weighs one, no longer moves a part.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  astroStyles,
  kind,
  onlyItsVisit,
  rules,
  selectors,
  visitedInside,
  weighsTwoElements,
  weightless,
} from "./css.js";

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

  it("finds every style rule's selectors and the properties it sets, in @media too, not a @keyframes' steps", () => {
    const css =
      ":where(.a) { color: red; margin: 0 } @media (x) { :where(.b) { gap: 1ch } } @keyframes k { 50% { opacity: 0 } }";
    expect(rules(css)).toEqual([
      { selectors: [":where(.a)"], properties: ["color", "margin"] },
      { selectors: [":where(.b)"], properties: ["gap"] },
    ]);
  });

  it("tells layout from looks: what can move a box or change its size, from what is only painted", () => {
    expect(kind("padding-inline-start")).toBe("layout");
    expect(kind("border-top-width")).toBe("layout");
    expect(kind("font-family")).toBe("layout");
    expect(kind("grid-template-columns")).toBe("layout");
    expect(kind("border-color")).toBe("look");
    expect(kind("border-radius")).toBe("look");
    expect(kind("z-index")).toBe("look");
    expect(kind("appearance")).toBe("look");
    expect(kind("--kind")).toBe("look");
    // A shorthand that sets both, a border's width and its colour, is written as its longhands.
    expect(kind("border-top")).toBe("mixed");
    expect(kind("made-up")).toBeUndefined();
  });

  it("calls a selector two elements' weight when a weightless one is followed by :not(tds-layout tds-layout)", () => {
    expect(weighsTwoElements(":where(.a):not(tds-layout tds-layout)")).toBe(true);
    expect(weighsTwoElements(":where(.a):not(tds-layout tds-layout)::before")).toBe(true);
    expect(weighsTwoElements(":where(.a)")).toBe(false);
    expect(weighsTwoElements(":where(.a):not(tds-layout)")).toBe(false);
    expect(weighsTwoElements(".a:not(tds-layout tds-layout)")).toBe(false);
    expect(weighsTwoElements(":where(.a)::before:not(tds-layout tds-layout)")).toBe(false);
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

describe("every component's own rules", () => {
  const sheets = [
    ...files("packages/react/src", ".module.css").map((f) => [f, readFileSync(join(root, f), "utf8")]),
    ...files("packages/astro/src", ".astro").map((f) => [f, astroStyles(readFileSync(join(root, f), "utf8"))]),
  ];
  const layout = (properties: string[]) => properties.some((p) => kind(p) === "layout");
  const looks = (properties: string[]) => properties.some((p) => kind(p) === "look");

  it("has components to check", () => {
    expect(sheets.length).toBeGreaterThan(0);
  });

  it.each(sheets)("%s names every property it sets as layout or a look", (_, css) => {
    const properties = rules(css).flatMap((r) => r.properties);
    expect(properties.length).toBeGreaterThan(0);
    expect(properties.filter((p) => kind(p) === undefined)).toEqual([]);
    expect(properties.filter((p) => kind(p) === "mixed")).toEqual([]);
  });

  it.each(sheets)("%s never sets layout and looks in one rule", (_, css) => {
    expect(rules(css).filter((r) => layout(r.properties) && looks(r.properties))).toEqual([]);
  });

  it.each(sheets)("%s weighs two element names where it sets layout, and nothing where it sets looks", (_, css) => {
    const layoutRules = rules(css).filter((r) => layout(r.properties));
    const lookRules = rules(css).filter((r) => !layout(r.properties));
    expect(layoutRules.flatMap((r) => r.selectors).filter((s) => !weighsTwoElements(s))).toEqual([]);
    // But a visited link's: :visited can't sit inside the :where() (above), so that rule weighs a class.
    expect(lookRules.flatMap((r) => r.selectors).filter((s) => !weightless(s) && !onlyItsVisit(s))).toEqual([]);
  });
});

describe("Astro adds nothing to an atom's rules", () => {
  // A scoped style would get Astro's attribute on every rule, which weighs as much as a class: a site's rule for an
  // element would lose to the Astro atom and win over the React one. Global, the rules weigh what React's do, and their
  // class names are the system's own, so they meet no site's.
  const astro = files("packages/astro/src", ".astro").map((f) => [f, readFileSync(join(root, f), "utf8")]);

  it.each(astro)("%s keeps its style global, under class names the system's own", (_, source) => {
    expect([...source.matchAll(/<style([^>]*)>/g)].map((m) => m[1].trim())).toEqual(["is:global"]);
    const classes = selectors(astroStyles(source)).flatMap((s) => [...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.filter((c) => !c.startsWith("tds-"))).toEqual([]);
  });
});
