// What the map and the tree show is read from the code. These hold it to what the code says.
import { cases, handBuiltOnly, levels, type Part } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import { SETTLE } from "@tasos/portrait";
import { cssFile, tokens } from "@tasos/tokens";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { means } from "../src/about.js";
import site from "../src/site.json";
import { SITE, chain, groups, system, type Id } from "../src/system.js";

const node = (part: Part) => system.find((x) => x.part === part)!;
const parts = Object.keys(cases) as Part[];
const RANK = { atoms: 0, molecules: 1, organisms: 2 };
const sorted = <T extends string = Id>(of: Iterable<T>) => [...of].sort();

describe("the system", () => {
  it("has every part that has cases, each with a level and one line about it", () => {
    expect(system.map((x) => x.part).sort()).toEqual([...parts].sort());
    for (const x of system) {
      expect(x.level, x.part).toBe(levels[x.part]);
      expect(x.about, x.part).toMatch(/^[A-Z].{15,110}\.$/);
    }
  });

  it("puts each part at the level its Storybook story does", () => {
    const stories = new URL("../../storybook/astro/stories/", import.meta.url);
    const titles = readdirSync(stories)
      .filter((f) => f.endsWith(".stories.ts"))
      .map((f) => readFileSync(new URL(f, stories), "utf8").match(/title: "(\w+)\/([^"]+)"/)!);
    expect(Object.fromEntries(titles.map(([, level, name]) => [name.replaceAll(" ", ""), level.toLowerCase()]))).toEqual(
      Object.fromEntries(parts.map((part) => [pascal(part), levels[part]])),
    );
  });

  it("reads what a part is made of from its imports, and where it is used from the others'", () => {
    expect(node("nav").madeOf.sort()).toEqual(["path-title", "theme-switch", "title-bar"]);
    expect(node("lights").usedIn).toEqual(["title-bar"]);
    expect(node("title-bar").usedIn.sort()).toEqual(["diagram", "nav"]);
    // Only a piece of the printout imports the link.
    expect(node("printout").madeOf).toContain("link");
    expect([node("key").madeOf, node("key").usedIn]).toEqual([[], []]);
  });

  it("makes no part of a part from a higher level", () => {
    for (const x of system) for (const of of x.madeOf) expect(RANK[levels[of]], `${x.part} of ${of}`).toBeLessThanOrEqual(RANK[x.level]);
  });

  it("names the tokens a part's own styles and markup use, by group", () => {
    expect(node("lights").tokens).toEqual(["colours", "corners", "terminal-sizes"]);
    expect(node("glyph").tokens).toEqual(["glyphs"]);
    // A colour a helper gives (a tone, a printed page's) is a token as much as one written in the styles.
    for (const part of ["message", "status", "status-line", "printout"] as const) expect(node(part).tokens, part).toContain("terminal-colours");
    expect(node("footer").tokens).not.toContain("terminal-colours");
    for (const x of system) for (const g of x.tokens) expect(groups.map((y) => y.id)).toContain(g);
  });

  it("says what each motion token means, and nothing of one that isn't there", () => {
    const names = [...cssFile().matchAll(/--(motion-[a-z-]+):/g)].map(([, name]) => name);
    expect(sorted(Object.keys(means))).toEqual(sorted([...new Set(names)]));
    // An editor shows the same words, from the comment on each token.
    const code = readFileSync(new URL("../../packages/tokens/src/tokens.ts", import.meta.url), "utf8");
    for (const [name, words] of Object.entries(means)) expect(code, name).toMatch(new RegExp(`/\\*\\* ${words.replace(/[.?()]/g, "\\$&")} \\*/\\s+${name.slice("motion-".length)}:`));
  });

  it("has a portrait that rests when the tokens say: it reads no tokens, so its five seconds are its own", () => {
    expect(SETTLE).toBe(tokens.motion.rest);
  });

  it("has every name in the tokens' stylesheet in one group", () => {
    const names = new Set([...cssFile().matchAll(/--([a-z0-9-]+)\s*:/gi)].map(([, name]) => name));
    const homes = [...names].map((name) => [name, groups.filter((g) => (g.css as readonly string[]).includes(name.split("-")[0])).length]);
    expect(homes.filter(([, n]) => n !== 1)).toEqual([]);
  });

  it("says which frameworks have a part", () => {
    expect(node("glyph").frameworks).toEqual(["astro", "react", "vue", "svelte", "angular"]);
    for (const part of handBuiltOnly) expect(node(part).frameworks, part).toEqual(["astro", "react"]);
  });

  it("knows what the live site uses, and only parts there are", () => {
    for (const part of site.parts) expect(parts).toContain(part);
    expect(node("window").onSite).toBe(true);
    expect(site.version).toMatch(/^deploy \d+$/);
  });
});

describe("a chain", () => {
  it("can't take one thing for another: no two on the map share a name", () => {
    const ids = [...system.map((x) => x.part), ...groups.map((g) => g.id), SITE];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("runs from a part's tokens, through all it is used in, to the live site", () => {
    const { lit, lines } = chain("lights");
    expect(sorted(lit)).toEqual(sorted(["lights", "title-bar", "nav", "diagram", SITE, "colours", "corners", "terminal-sizes"]));
    expect(lines).toContainEqual(["lights", "title-bar"]);
    expect(lines).toContainEqual(["title-bar", "nav"]);
    expect(lines).toContainEqual(["terminal-sizes", "lights"]);
    expect(lines).toContainEqual(["nav", SITE]);
    // The nav's own tokens and other parts are the nav's, not the lights'.
    expect(lines.flat()).not.toContain("space");
    expect(lines.flat()).not.toContain("path-title");
  });

  it("runs down through all a part is made of, and that much of the tokens", () => {
    const { lit, lines } = chain("nav");
    for (const id of ["title-bar", "lights", "path-title", "theme-switch", "corners"]) expect(lit, id).toContain(id);
    expect(lit).not.toContain("diagram");
    expect(lines).toContainEqual(["lights", "title-bar"]);
  });

  it("starts at a token or ends at the live site just as well", () => {
    expect(chain("corners").lit).toContain("lights");
    expect(chain("corners").lit).toContain("nav");
    expect(chain(SITE).lit).toContain("lights");
    expect(chain(SITE).lines).not.toContainEqual([SITE, SITE]);
  });

  it("draws each line once, and only between things it lights", () => {
    for (const id of [...system.map((x) => x.part), ...groups.map((g) => g.id), SITE] as Id[]) {
      const { lit, lines } = chain(id);
      expect(new Set(lines.map(String)).size, id).toBe(lines.length);
      for (const end of lines.flat()) expect(lit, `${id}: ${end}`).toContain(end);
    }
  });
});
