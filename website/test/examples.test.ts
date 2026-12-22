import { cases, frameOf, type Case, type Part } from "@tasos/cases";
import { describe, expect, it } from "vitest";
import { examples, setup } from "../src/examples.js";
import { system } from "../src/system.js";
import { titles } from "../src/titles.js";

const all = system.flatMap(({ part, frameworks }) => frameworks.flatMap((framework) => examples(part, framework).map((x) => ({ part, framework, ...x }))));

describe("the examples", () => {
  it("each have a title in plain words, and no title is left over", () => {
    const shown = new Set(all.map((x) => `${x.part}/${x.name}`));
    expect([...shown].filter((x) => !titles[x])).toEqual([]);
    expect(Object.keys(titles).filter((x) => !shown.has(x))).toEqual([]);
    for (const { part } of system) {
      const names = examples(part, "astro").map((x) => x.title);
      expect(new Set(names).size, part).toBe(names.length);
    }
  });

  it("say so, where their look comes from something round them that the code doesn't show", () => {
    for (const { part, name, note } of all) {
      const c = (cases[part as Part] as Case[]).find((x) => x.name === name)!;
      const round = Object.keys(frameOf(part as Part, c).attributes).filter((k) => ["data-work-view", "data-footer-room"].includes(k));
      if (round.length) expect(note, `${part}/${name}`).toMatch(/data-work-view|--footer-room/);
    }
    expect(examples("diagram", "astro").find((x) => x.name === "stacked")!.note).toBeTruthy();
  });

  it("show the file they import by the name it has", () => {
    for (const { part, framework, code, data } of all) {
      const from = /from "\.\/([\w.-]+)\.js"/.exec(code)?.[1];
      expect(from, `${part} ${framework}`).toBe(data?.file);
    }
  });

  it("name the styles each framework needs", () => {
    expect(setup("react")).toBe('import "@tasos/tokens/tokens.css";\n');
    expect(setup("vue")).toContain('import "@tasos/vue/styles.css";');
    expect(setup("angular")).toContain('@import "@tasos/angular/styles.css";');
  });
});
