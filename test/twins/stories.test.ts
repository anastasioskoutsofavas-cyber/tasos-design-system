// Every case is a story in all five Storybooks, named as the case is (in PascalCase), and every story says by whose
// hand its version is built, or that it is compiled; the Astro stories say why their controls are off.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cases, handBuiltOnly, type Part } from "@tasos/cases";
import { compiled } from "@tasos/mitosis/parts";
import { drawn, story as astroStory } from "../../storybook/astro/stories/case.js";
import { names, storyFile } from "../../storybook/compiled/stories.mjs";
import { story as angularStory } from "../../storybook/angular/case.js";
import { story as reactStory } from "../../storybook/react/stories/case.js";
import { story as svelteStory } from "../../storybook/svelte/case.js";
import { story as vueStory } from "../../storybook/vue/case.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const pascal = (kebab: string) => kebab.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());

const storybooks = [
  { framework: "React", file: (atom: string) => `storybook/react/stories/${pascal(atom)}.stories.tsx`, story: reactStory },
  { framework: "Astro", file: (atom: string) => `storybook/astro/stories/${pascal(atom)}.stories.ts`, story: astroStory },
] as const;

describe("every case has a story in both Storybooks", () => {
  for (const { framework, file, story } of storybooks) {
    for (const [atom, list] of Object.entries(cases) as [Part, (typeof cases)[Part]][]) {
      it(`${framework}: ${atom}`, () => {
        const source = readFileSync(root + file(atom), "utf8");
        const exported = [...source.matchAll(/^export const (\w+) = story\("([a-z-]+)", "([a-z0-9-]+)"\);$/gm)];
        expect(exported.map((m) => m[1])).toEqual(list.map((c) => pascal(c.name)));
        expect(exported.map((m) => [m[2], m[3]])).toEqual(list.map((c) => [atom, c.name]));
        // A part whose cases hold more than words is drawn as the Astro twin page draws it, from its case.
        const meta = /^export default \{ title: "[^"]+", component: Drawn \};$/m;
        if (framework === "Astro" && drawn(atom)) expect(source).toMatch(meta);
        for (const c of list) {
          const { parameters } = story(atom, c.name);
          expect(parameters.docs.description.story).toMatch(new RegExp(`^Hand-built in ${framework}\\.`));
          if (framework === "Astro") {
            expect(parameters).toMatchObject({ controls: { disable: true } });
            expect(parameters.docs.description.story).toContain("controls are off");
          }
        }
      });
    }
  }
});

/** Every part Mitosis compiles, with its cases: the ones built by hand only have no story in Vue, Svelte or Angular. */
const compiledCases = (Object.entries(cases) as [Part, (typeof cases)[Part]][]).filter(([part]) => !handBuiltOnly.includes(part));

describe("the compiled Storybooks tell React's stories", () => {
  it("a part is compiled, or built by hand only, never both or neither", () => {
    expect([...compiled, ...handBuiltOnly].sort()).toEqual(Object.keys(cases).sort());
  });

  it("every part, every case", () => {
    expect([...names].sort()).toEqual(compiledCases.map(([part]) => pascal(part)).sort());
    for (const [part, list] of compiledCases) {
      const exported = [...storyFile(pascal(part)).matchAll(/^export const (\w+) = story\("([a-z-]+)", "([a-z0-9-]+)"\);$/gm)];
      expect(exported.map((m) => m.slice(1))).toEqual(list.map((c) => [pascal(c.name), part, c.name]));
    }
  });

  for (const [framework, story] of [["Vue", vueStory], ["Svelte", svelteStory], ["Angular", angularStory]] as const) {
    it(`${framework}: each says it is compiled, and how it is shown`, () => {
      for (const [part, list] of compiledCases) {
        for (const c of list) {
          const { parameters } = story(part, c.name);
          expect(parameters.docs.description.story).toMatch(new RegExp(`^Compiled by Mitosis to ${framework}\\b`));
          expect(parameters.theme).toBe(c.theme ?? "light");
          if (c.theme === "dark") expect(parameters.docs.description.story).toContain("On the dark page.");
        }
      }
    });
  }
});
