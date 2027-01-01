// What each part's page says the part takes is read from the part's own code. These hold it to that code, and to what
// the examples give.
import { cases, type Case, type Part } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { install, setup } from "../src/examples.js";
import { frameworks, system, type Framework } from "../src/system.js";
import { takes } from "../src/takes.js";
import { usage } from "../src/usage.js";

const file = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const every = system.flatMap(({ part, frameworks }) => frameworks.map((framework) => ({ part, framework })));
const row = (part: Part, framework: Framework, name: string) => takes(part, framework).rows.find((x) => x.name === name);

describe("what a part takes", () => {
  it("is said of every part in every framework it has, each thing once, with its type and a line about it", () => {
    for (const { part, framework } of every) {
      const { rows, rest } = takes(part, framework);
      const at = `${part} in ${framework}`;
      expect(new Set(rows.map((x) => x.name)).size, at).toBe(rows.length);
      for (const x of rows) {
        expect(x.type, `${at}: ${x.name}`).toMatch(/\S/);
        // No word that only says how the code is written.
        expect(x.type, `${at}: ${x.name}`).not.toMatch(/readonly|unknown|\/\*|keyof|typeof|undefined|<R>/);
        expect(x.about, `${at}: ${x.name}`).toMatch(/^\S.*[.)]$/);
      }
      expect(rest, at).toMatch(/^[A-Z].*\.$/);
    }
  });

  it("has everything the examples give a part, by the name they give it", () => {
    for (const { part, framework } of every) {
      const { rows, rest } = takes(part, framework);
      const known = new Set(rows.map((x) => x.name));
      for (const c of cases[part] as Case[]) {
        const compiled = framework !== "astro" && framework !== "react";
        for (const prop of Object.keys(c.props)) {
          // An attribute of the element underneath is said in one sentence, not a row each.
          if (known.has(compiled && prop === "as" ? "tag" : prop) || (/goes to its/.test(rest) && ["href", "type", "id", "placeholder", "rows", "aria-label"].includes(prop))) continue;
          expect.fail(`${part} in ${framework} is given ${prop}, and its page doesn't say so`);
        }
        for (const slot of Object.keys(c.slots ?? {})) expect(known, `${part} in ${framework}`).toContain(slot);
      }
    }
  });

  it("names every slot an Astro part has, and no other", () => {
    for (const { part } of system) {
      const slots = new Set([...file(`packages/astro/src/${pascal(part)}.astro`).matchAll(/<slot(?=[\s/>])(?: name="([^"]+)")?/g)].map(([, name]) => name ?? "default slot"));
      const said = takes(part, "astro").rows.filter((x) => /\bslot\b/.test(x.type)).map((x) => x.name);
      expect(said.sort(), part).toEqual([...slots].sort());
    }
  });

  it("names every event an Astro part tells the page", () => {
    const tells = { "question-picker": ["tds:pick", "tds:enter"], printout: ["tds:show"], terminal: ["tds:ask"], "view-switch": ["tds:view"], filter: ["tds:filter"], window: ["tds:window"] };
    for (const { part } of system) {
      expect(takes(part, "astro").rows.filter((x) => x.name.startsWith("tds:")).map((x) => x.name), part).toEqual(tells[part as keyof typeof tells] ?? []);
    }
    // And there is no event in the code that this list doesn't have.
    const code = system.map(({ part }) => file(`packages/astro/src/${pascal(part)}.astro`)).join("\n") + file("packages/behaviour/src/index.ts");
    for (const [name] of code.matchAll(/tds:[a-z]+/g)) expect(Object.values(tells).flat()).toContain(name);
  });

  it("says a message's dot, element and words, each framework in its own way", () => {
    for (const framework of frameworks) {
      expect(row("message", framework, "tone")).toMatchObject({ needed: false, type: expect.stringMatching(/"cyan".*"ink"/), about: expect.stringContaining("The dot's colour") });
    }
    expect(row("message", "react", "as")!.type).toBe('"div" | "li"');
    expect(row("message", "vue", "tag")!.type).toBe('"div" | "li"');
    expect(row("message", "react", "children")).toMatchObject({ needed: true, type: "ReactNode" });
    expect(row("message", "astro", "default slot")!.about).toBe(row("message", "react", "children")!.about);
    expect(row("message", "svelte", "default slot")!.type).toBe("slot");
  });

  it("says how an event is heard in each framework", () => {
    expect(row("question-picker", "react", "onPick")!.type).toBe("(value: string) => void");
    expect(row("question-picker", "vue", "@pick")!.type).toBe("(value: string) => void");
    expect(row("question-picker", "svelte", "onPick")).toBeDefined();
    expect(row("question-picker", "angular", "onPick")).toBeDefined();
  });

  it("says which words may be a slot instead, and only Angular's page has the switch for it", () => {
    for (const framework of ["vue", "svelte", "angular"] as const) expect(row("footer", framework, "command")!.type).toBe("string, or a slot");
    expect(row("footer", "vue", "slotCommand")).toBeUndefined();
    expect(row("footer", "angular", "slotCommand")!.type).toBe("true");
  });

  it("takes a field's two shapes, one line and many, as one", () => {
    expect(row("text-field", "react", "multiline")).toMatchObject({ needed: false, type: "boolean" });
    expect(takes("text-field", "react").rest).toMatch(/<textarea> or <input>/);
    expect(row("link", "astro", "as")).toMatchObject({ needed: false, type: '"a" | "button"' });
  });
});

describe("before the first one", () => {
  it("installs a framework's packages with the README's own command, every one from the release the packages are at", () => {
    const { version } = JSON.parse(file("packages/tokens/package.json"));
    for (const framework of frameworks) {
      const command = install(framework);
      expect(file("README.md").replace(/^ +/gm, "")).toContain(command.replace(/^ +/gm, ""));
      expect(command).toMatch(/^npm install \\\n/);
      expect(command).toMatch(new RegExp(`tasos-${framework}-[\\d.]+\\.tgz$`));
      expect([...new Set([...command.matchAll(/download\/v([\d.]+)\//g)].map(([, v]) => v))]).toEqual([version]);
      // Every package the code on a page imports is in it.
      const code = system.filter((x) => x.frameworks.includes(framework)).flatMap((x) => (cases[x.part] as Case[]).map((c) => usage(x.part, c, framework)));
      for (const [, name] of [setup(framework), ...code].join("\n").matchAll(/(?:from |import )"@tasos\/([a-z]+)/g)) expect(command, name).toContain(`tasos-${name}-`);
    }
  });
});
