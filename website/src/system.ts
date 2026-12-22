// The system as the map and the tree show it, read from the code when the site is built: what a part is made of is what
// its Astro version imports, and its tokens are the ones its markup and its styles name.
import { cases, handBuiltOnly, levels, type Level, type Part } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import { cssFile } from "@tasos/tokens";
import { about } from "./about.js";
import site from "./site.json";

export const frameworks = ["astro", "react", "vue", "svelte", "angular"] as const;
export type Framework = (typeof frameworks)[number];

/** The tokens in the groups a person would sort them into: each group's names in the stylesheet, or in the script. */
export const groups = [
  { id: "colours", name: "colours", css: ["color", "action"], keys: ["color", "dark"] },
  { id: "terminal-colours", name: "terminal colours", css: ["ansi"], keys: ["ansi"] },
  { id: "work-kinds", name: "kinds of work", css: ["kind"], keys: ["kind"] },
  { id: "type", name: "type", css: ["font", "type", "weight", "field"], keys: ["font", "type", "weight"] },
  { id: "space", name: "space", css: ["space", "gutter", "cards", "hero"], keys: ["space", "gutter", "cards", "hero", "breakpoint"] },
  { id: "corners", name: "corners", css: ["radius"], keys: ["radius"] },
  { id: "focus", name: "focus", css: ["focus"], keys: ["focus"] },
  { id: "glyphs", name: "glyphs", css: ["claude", "glyph"], keys: ["claude"] },
  { id: "terminal-sizes", name: "terminal sizes", css: ["term", "win", "window"], keys: ["terminal", "window"] },
  { id: "diagrams", name: "diagrams", css: ["diagram"], keys: ["diagram"] },
  { id: "motion", name: "motion", css: ["motion"], keys: ["motion"] },
] as const;
export type Group = (typeof groups)[number]["id"];

/** The live site's place on the map. */
export const SITE = "live-site";
export type Id = Part | Group | typeof SITE;

export interface Node {
  part: Part;
  /** The part as its component is called: StatusLine. */
  name: string;
  level: Level;
  about: string;
  madeOf: Part[];
  usedIn: Part[];
  tokens: Group[];
  onSite: boolean;
  frameworks: readonly Framework[];
  /** Its page in each framework's Storybook. */
  docs: string;
}

const sources: Record<string, string> = import.meta.glob("../../packages/astro/src/**/*.astro", {
  query: "?raw",
  import: "default",
  eager: true,
});
const source = (file: string) => {
  const found = Object.keys(sources).find((path) => path.endsWith(`/astro/src/${file}`));
  if (!found) throw new Error(`No ${file} in packages/astro/src`);
  return sources[found];
};
const partOf = new Map((Object.keys(cases) as Part[]).map((part) => [`${pascal(part)}.astro`, part]));

/** The parts a file imports, and the ones its own pieces do, with those files' text. */
function read(file: string): { parts: Part[]; text: string } {
  const text = source(file);
  const parts: Part[] = [];
  let all = text;
  for (const [, from] of text.matchAll(/from "(\.[^"]+\.astro)"/g)) {
    const part = partOf.get(from.split("/").at(-1)!);
    if (part) parts.push(part);
    else {
      const piece = read(from.replace(/^\.\//, ""));
      parts.push(...piece.parts);
      all += piece.text;
    }
  }
  return { parts: [...new Set(parts)], text: all };
}

/** The names the tokens' stylesheet gives: a part's own custom properties aren't tokens. */
const defined = new Set([...cssFile().matchAll(/--([a-z0-9-]+)\s*:/gi)].map(([, name]) => name));
const tokensIn = (text: string): Group[] => {
  const css = [...text.matchAll(/var\(--([a-z0-9-]+)/gi)].map(([, name]) => name).filter((name) => defined.has(name));
  // A tone, and a printed page's colour, are a terminal colour's name, turned into its property by a helper.
  if (/\b(toneVar|ansiColour)\(/.test(text)) css.push("ansi");
  const keys = [...text.matchAll(/\btokens\.([a-z]+)/gi)].map(([, key]) => key);
  return groups
    .filter((g) => css.some((name) => (g.css as readonly string[]).includes(name.split("-")[0])) || keys.some((key) => (g.keys as readonly string[]).includes(key)))
    .map((g) => g.id);
};

const stories: Record<string, string> = import.meta.glob("../../storybook/astro/stories/*.stories.ts", { query: "?raw", import: "default", eager: true });
/** Each part's page in a Storybook, from its story's title: "Atoms/Text Field" is atoms-text-field--docs. */
const docs = new Map(
  Object.values(stories).map((text) => {
    const title = text.match(/title: "([^"]+)"/)![1];
    return [title.split("/")[1].replaceAll(" ", ""), `${title.toLowerCase().replace(/[^a-z]+/g, "-")}--docs`];
  }),
);

const parts = Object.keys(levels) as Part[];
const files = new Map(parts.map((part) => [part, read(`${pascal(part)}.astro`)]));

export const system: Node[] = parts.map((part) => ({
  part,
  name: pascal(part),
  level: levels[part],
  about: about[part],
  madeOf: files.get(part)!.parts,
  usedIn: parts.filter((other) => files.get(other)!.parts.includes(part)),
  tokens: tokensIn(files.get(part)!.text),
  onSite: site.parts.includes(part),
  frameworks: handBuiltOnly.includes(part) ? frameworks.slice(0, 2) : frameworks,
  docs: docs.get(pascal(part))!,
}));

/** Every line of the map, from what is used to what uses it. */
export const lines: (readonly [Id, Id])[] = system.flatMap((x) => [
  ...x.tokens.map((g) => [g, x.part] as const),
  ...x.madeOf.map((of) => [of, x.part] as const),
  ...(x.onSite ? [[x.part, SITE] as const] : []),
]);

/** Everything one thing on the map is made of and is used in, all the way both ways, with the lines that join them. */
export function chain(id: Id): { lit: Id[]; lines: (readonly [Id, Id])[] } {
  const walk = (from: 0 | 1) => {
    const lit = new Set<Id>([id]);
    for (const at of lit) for (const line of lines) if (line[from] === at) lit.add(line[from === 0 ? 1 : 0]);
    return lit;
  };
  const [up, down] = [walk(0), walk(1)];
  return {
    lit: [...new Set([...up, ...down])],
    lines: lines.filter(([a, b]) => (up.has(a) && up.has(b)) || (down.has(a) && down.has(b))),
  };
}
