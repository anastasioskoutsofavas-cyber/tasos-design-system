// The compiler's own rules: Angular's one fix-up step, the shared stylesheet, and what every compiled part must have.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fixAngular } from "../angular-fixups.mjs";
import { compilePart } from "../generate.mjs";
import { compiled, pascal } from "../parts.mjs";
import { styles } from "../styles.mjs";
import { fixSvelte } from "../svelte-fixups.mjs";

const astro = new URL("../../astro/src/", import.meta.url).pathname;

describe("Angular's fix-up step", () => {
  it("gives a slot drawn twice one template", () => {
    const out = fixAngular("template: `<a><ng-content></ng-content></a><b><ng-content></ng-content></b>`");
    expect(out.match(/<ng-content/g)).toHaveLength(1);
    expect(out.match(/\*ngTemplateOutlet="contentSlot"/g)).toHaveLength(2);
  });

  it("does the same for a named slot, apart from the default one", () => {
    const named = '<ng-content select="[own-words]"></ng-content>';
    const out = fixAngular(`template: \`<i><ng-content></ng-content></i>${named}<b>${named}</b>\``);
    expect(out.match(/<ng-content select="\[own-words\]"/g)).toHaveLength(1);
    expect(out.match(/\*ngTemplateOutlet="ownWordsSlot"/g)).toHaveLength(2);
    expect(out).toContain("<i><ng-content></ng-content></i>");
  });

  it("finds an element when the part starts, and spreads nothing safely", () => {
    expect(fixAngular('@ViewChild("root") root')).toBe('@ViewChild("root", { static: true }) root');
    // Mitosis's own names for what takes attributes: read after the first draw, when a conditional one is there too.
    expect(fixAngular('@ViewChild("elRef0") elRef0')).toBe('@ViewChild("elRef0") elRef0');
    expect(fixAngular("Object.keys(target)")).toBe("Object.keys(target ?? {})");
  });

  it("leaves alone what needs no fix", () => {
    const one = "template: `<a><ng-content></ng-content></a>`";
    expect(fixAngular(one)).toBe(one);
  });
});

describe("Svelte's fix-up step", () => {
  const code = [
    '<script context="module" lang="ts">',
    "  export type P = { items: string[]; tone?: string; hint?: string };",
    "</script>",
    '  export let items: P["items"];',
    '  export let tone: P["tone"];',
    '  export let hint: P["hint"] = "Pick";',
    "  function stringifyStyles(stylesObj) {",
  ].join("\n");

  it("lets an app leave out what is optional, and still asks for what isn't", () => {
    const out = fixSvelte(code);
    expect(out).toContain('export let tone: P["tone"] = undefined;');
    expect(out).toContain('export let items: P["items"];');
    expect(out).toContain('export let hint: P["hint"] = "Pick";');
  });

  it("writes the module script as Svelte 5 does, and types the style helper", () => {
    expect(fixSvelte(code)).toContain('<script module lang="ts">');
    expect(fixSvelte(code)).toContain("stringifyStyles(stylesObj: Record<string, unknown>)");
  });
});

describe("the shared stylesheet", () => {
  it("is every Astro part's styles, and nothing round them", () => {
    const css = styles(astro);
    expect(css).toContain(":where(.tds-message)");
    expect(css).toContain(":where(.tds-diagram-frame)");
    expect(css).not.toMatch(/<\/?style/);
  });
});

describe("every compiled part", () => {
  for (const part of compiled) {
    const name = pascal(part);
    it(`${name} compiles to all three, says so, and has a tag of its own in Angular`, () => {
      for (const framework of ["vue", "svelte", "angular"] as const) {
        expect(compilePart(framework, name).split("\n")[0]).toContain(`Compiled by Mitosis 0.14.4 from ${name}.lite.tsx`);
      }
      expect(compilePart("angular", name)).toContain(`selector: "tds-${part}"`);
    });
  }

  it("pins the version its label names", () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(manifest.devDependencies["@builder.io/mitosis"]).toBe("0.14.4");
  });
});
