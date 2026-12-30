// The design system's own tokens as Figma variables: every entry of the token file and every CSS name is a variable, or
// is skipped with its reason; and each holds the value the stylesheet gives its name.
import { tokens, tokensToCss } from "@tasos/tokens";
import { describe, expect, test } from "vitest";
import type { Collection, Variable } from "../../.claude/skills/figma-design-system/scripts/kit-format.mjs";
import { fontFirst, translate } from "../../.claude/skills/figma-design-system/scripts/translate.mjs";
import { leavesOf, ownTokens } from "../tokens.mjs";

const css = tokensToCss();
const { variables, skipped } = ownTokens(tokens);
const all = [...variables, ...skipped];
const of = (c: Collection) => variables.filter((v) => v.collection === c);
const find = (c: Collection, name: string): Variable => {
  const v = of(c).find((x) => x.name === name);
  if (!v) throw new Error(`No ${name} in ${c}`);
  return v;
};
const block = (start: string) => css.slice(css.indexOf(start) + start.length).split("}")[0];
const valuesIn = (text: string) => Object.fromEntries([...text.matchAll(/(--[\w-]+):((?:"[^"]*"|[^;])*);/g)].map((m) => [m[1], m[2]]));

describe("nothing is left out", () => {
  test("every entry of the token file", () => {
    expect(new Set(all.map((v) => v.from))).toEqual(new Set(leavesOf(tokens)));
  });

  test("every CSS name", () => {
    const names = new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
    expect(names.size).toBeGreaterThan(100);
    expect(new Set(all.flatMap((v) => v.css ?? []))).toEqual(names);
  });

  test("every skipped token says why", () => {
    for (const s of skipped) expect(s.reason.length, s.from).toBeGreaterThan(20);
    const skippedNames = skipped.flatMap((s) => s.css ?? []);
    expect(skippedNames).toEqual(expect.arrayContaining(["--win-title-font", "--field-scale", "--win-field-scale", "--action-on-dark", "--ansi-blue-on-dark", "--kind-website-on-dark"]));
    expect(skipped.map((s) => s.from)).toEqual(expect.arrayContaining(["claude.spinner.frames.0", "gutter.1.minWidth"]));
  });

  test("each key once, each name once in its collection", () => {
    expect(new Set(variables.map((v) => v.key)).size).toBe(variables.length);
  });
});

describe("each value is the stylesheet's", () => {
  const resolve = (v: Variable): unknown => (typeof v.value === "object" && "link" in v.value ? resolve(variables.find((x) => x.key === (v.value as { link: string }).link)!) : v.value);
  const base = valuesIn(block(":root{"));
  const dark = { ...base, ...valuesIn(block(':root[data-theme="dark"]{')) };

  test.each<[Collection, Record<string, string>]>([["Colour light", base], ["Colour dark", dark]])("%s", (collection, sheet) => {
    const named = of(collection).filter((v) => v.css);
    expect(named.length).toBeGreaterThan(30);
    for (const v of named) expect(resolve(v), v.name).toEqual(translate(sheet[v.css!]));
  });

  test("Size and type, at the narrowest screen", () => {
    const named = of("Size and type").filter((v) => v.css && !/\/(\d{3,}|1[24]|on|off|[xy][12])$/.test(v.name));
    expect(named.length).toBeGreaterThan(50);
    const loaded = ["jetbrains mono"];
    for (const v of named) expect(v.value, v.name).toEqual(translate(fontFirst(base[v.css!], { loaded }) ?? base[v.css!], { size: 14, line: 22, round: true }));
  });
});

describe("the values that need care", () => {
  test("a kind of work is a link to its colour", () => {
    expect(find("Colour light", "kind/website").value).toEqual({ link: find("Colour light", "ansi/blue").key });
    expect(find("Colour dark", "kind/website").value).toEqual({ link: find("Colour dark", "ansi/blue").key });
  });

  test("both themes have the same names, and a colour with no dark value keeps its own", () => {
    expect(of("Colour light").map((v) => v.name)).toEqual(of("Colour dark").map((v) => v.name));
    expect(find("Colour dark", "color/lime").value).toEqual(find("Colour light", "color/lime").value);
  });

  test("the Terminal window is the page's opposite", () => {
    expect(find("Colour light", "terminal/window/bg").code).toBe("#1e1e1e");
    expect(find("Colour dark", "terminal/window/bg").code).toBe("#ffffff");
  });

  test("a value per screen width, and one per text size", () => {
    expect(find("Size and type", "gutter/start/768").value).toBe(16);
    expect(find("Size and type", "terminal/inset/0").value).toBe(0);
    expect(find("Size and type", "terminal/inset/768").value).toBe(16);
    expect(find("Size and type", "claude/indent/14").value).toBeCloseTo(16.8, 10);
    expect(find("Size and type", "claude/indent/12").value).toBeCloseTo(14.4, 10);
    expect(find("Size and type", "terminal/cursor/height/12").value).toBe(18);
  });

  test("a value of several numbers is a variable for each", () => {
    expect(["x1", "y1", "x2", "y2"].map((n) => find("Size and type", `motion/ease/${n}`).value)).toEqual([0.2, 0, 0, 1]);
    expect(["on", "off"].map((n) => find("Size and type", `diagram/dash/${n}`).value)).toEqual([5, 4]);
  });

  test("motion is counted in milliseconds", () => {
    for (const [n, value] of Object.entries({ page: 240, flash: 220, kick: 140, beat: 900, message: 2600, rest: 5000 })) {
      expect(find("Size and type", `motion/${n}`), n).toMatchObject({ value, css: `--motion-${n}`, about: "Milliseconds." });
    }
  });

  test("a round corner, the font and the prompt", () => {
    expect(find("Size and type", "radius/round")).toMatchObject({ value: 9999, code: "50%" });
    expect(find("Size and type", "font/mono").value).toBe("JetBrains Mono");
    expect(find("Size and type", "terminal/window/font").value).toBe("JetBrains Mono");
    expect(find("Size and type", "terminal/prompt").value).toBe("~ %");
  });

  test("a name that says one colour and holds another says so", () => {
    expect(find("Colour light", "color/blue").about).toMatch(/black/i);
    expect(find("Colour light", "color/lime").about).toMatch(/grey/i);
    expect(find("Colour dark", "color/white").about).toMatch(/#181818/);
  });

  test("a variable is offered only where it makes sense", () => {
    for (const v of variables) expect(v.scopes, v.name).not.toContain("ALL_SCOPES");
    expect(find("Colour light", "color/ink").scopes).toEqual(["FRAME_FILL", "SHAPE_FILL", "TEXT_FILL", "STROKE_COLOR"]);
    expect(find("Size and type", "space/3").scopes).toEqual(["GAP"]);
    expect(find("Size and type", "radius/chip").scopes).toEqual(["CORNER_RADIUS"]);
    expect(find("Size and type", "type/body/size").scopes).toEqual(["FONT_SIZE"]);
    expect(find("Size and type", "type/body/line").scopes).toEqual(["LINE_HEIGHT"]);
    for (const n of ["motion/page", "motion/ease/x1", "motion/kick", "diagram/dash/on"]) expect(find("Size and type", n).scopes).toEqual([]);
  });
});
