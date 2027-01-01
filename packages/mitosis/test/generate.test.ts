// The compiler's own rules: Angular's one fix-up step, the shared stylesheet, and what every compiled part must have.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compile } from "svelte/compiler";
import { fixAngular } from "../angular-fixups.mjs";
import { compilePart } from "../generate.mjs";
import { inOrder, ownership } from "../own.mjs";
import { compiled, pascal } from "../parts.mjs";
import { stateTypes } from "../state-types.mjs";
import { angularStyles, styles } from "../styles.mjs";
import { fixSvelte } from "../svelte-fixups.mjs";
import { jsxSpaces } from "../spaces.mjs";
import { fixVue } from "../vue-fixups.mjs";

const astro = new URL("../../astro/src/", import.meta.url).pathname;

describe("whose word is last", () => {
  const source = `<a role="link" title={props.title} {...props.attributes} class={a > b ? "x" : "y"} href={props.href} aria-label={props.label || "Go"} data-part="link">`;

  it("goes by the source's order, and what a part only hands on is the page's", () => {
    expect(ownership(source)).toEqual([
      { tag: "a", replaceable: ["role", "title", "href"], own: ["aria-label", "data-part"] },
    ]);
  });

  it("refuses a source it would read wrong", () => {
    expect(() => ownership(`<a {...(props.attributes ?? {})}>`)).toThrow("nowhere else");
    expect(() => ownership(`<a {...props.attributes}></a><a {...props.attributes}></a>`)).toThrow("one tag");
  });

  it("is put back however a framework writes an attribute", () => {
    const names = (tag: string) => [...tag.matchAll(/\n {4}(\S+?)(?==|\n)/g)].map(([, name]) => name);
    const vue = `<b></b><a role="link" data-part="link" :title="title" :aria-label="label || 'a > b'" :href="href" v-bind="attributes">`;
    expect(names(inOrder(vue, source, 'v-bind="attributes"'))).toEqual(["role", ":title", ":href", "v-bind", "data-part", ":aria-label"]);
    const svelte = `<a role="link" data-part="link" {title} {href} {...attributes} aria-label={label || "Go"}>`;
    expect(names(inOrder(svelte, source, "{...attributes}"))).toEqual(["role", "{title}", "{href}", "{...attributes}", "data-part", "aria-label"]);
    expect(() => inOrder("<i>", source, "{...attributes}")).toThrow("no <a>");
  });
});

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

  it("finds an element when the part starts", () => {
    expect(fixAngular('@ViewChild("root") root')).toBe('@ViewChild("root", { static: true }) root');
    // Mitosis's own names for what takes attributes: read after the first draw, when a conditional one is there too.
    expect(fixAngular('@ViewChild("elRef0") elRef0')).toBe('@ViewChild("elRef0") elRef0');
  });

  it("sets a textarea's value on the field itself, as the attribute does nothing there, and nothing for none", () => {
    const out = fixAngular('template: `<textarea [attr.value]="value"></textarea><input [attr.value]="value" />`,');
    expect(out).toContain(`<textarea [value]="value ?? ''">`);
    expect(out).toContain('<input [attr.value]="value" />');
  });

  it("starts behaviour again only for what its source names, and says so when Mitosis writes it another way", () => {
    const code = "  ngOnChanges(changes: SimpleChanges) {\n    if (x) {\n      this.turn();\n    }\n  }";
    const source = "onUpdate(() => {\n    state.turn();\n  }, [props.spin, props.tone]);";
    expect(fixAngular(code, source)).toContain('if (changes["spin"] || changes["tone"]) this.turn();');
    expect(() => fixAngular("ngOnInit() {}", source)).toThrow("turn");
    expect(() => fixAngular(code, "onUpdate(() => {\n    state.turn();\n  });")).toThrow("depends on");
    expect(() => fixAngular("setAttributes(el) {}")).toThrow("setAttributes");
  });

  it("leaves alone what needs no fix", () => {
    const one = "template: `<a><ng-content></ng-content></a>`";
    expect(fixAngular(one)).toBe(one);
  });
});

describe("Vue's fix-up step", () => {
  it("makes a field's value where it starts, not what it is set to each time, and leaves a radio's alone", () => {
    expect(fixVue('<input\n  :value="value"\n  v-bind="attributes"\n/>')).toContain(':value.attr="value"');
    expect(fixVue('<textarea\n  :value="value"\n  v-bind="attributes"\n></textarea>')).toBe(
      '<textarea\n  v-bind="attributes"\n>{{ value }}</textarea>',
    );
    const radio = '<input type="radio" :value="option.value" />';
    expect(fixVue(radio)).toBe(radio);
    expect(compilePart("vue", "TextField")).not.toContain(':value="value"');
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

  it("is used as it is by an app that asks for runes in every file", () => {
    for (const part of compiled) {
      const source = compilePart("svelte", pascal(part));
      expect(() => compile(source, { runes: true, filename: `${pascal(part)}.svelte` }), part).not.toThrow();
    }
  });

  it("writes the module script as Svelte 5 does, and types the style helper", () => {
    expect(fixSvelte(code)).toContain('<script module lang="ts">');
    expect(fixSvelte(code)).toContain("stringifyStyles(stylesObj: Record<string, unknown>)");
  });
});

describe("a slot that also takes words", () => {
  it("draws the slot instead of the words, and never the slot's own function, in Svelte", () => {
    const out = fixSvelte('{#if did || $$slots.did}<b>{did}<slot name="did" /></b>{/if}');
    expect(out.split("\n").at(-1)).toBe('{#if did || $$slots.did}<b>{$$slots.did ? "" : did}<slot name="did" /></b>{/if}');
  });
});

describe("the types Mitosis drops", () => {
  it("are put back: what starts as null holds a function that lets go, and an element is there once it is used", () => {
    expect(stateTypes("vue", "const stop = ref(null);\nconst star = ref<HTMLElement>(null);")).toBe(
      "const stop = ref<(() => void) | null>(null);\nconst star = ref<HTMLElement>(null!);",
    );
    expect(stateTypes("svelte", "  let star;\n  let stop = null;")).toBe("  let star: any;\n  let stop: (() => void) | null = null;");
    expect(stateTypes("angular", "  stop = null;\n    this.stop = null;")).toBe("  stop: (() => void) | null = null;\n    this.stop = null;");
  });
});

describe("a fix-up step that finds nothing to fix", () => {
  const field = "<input {...props.attributes} value={props.value} /><textarea {...props.attributes} value={props.value}></textarea>";

  it("stops the build, where the source has what it fixes", () => {
    const vue = (input: string, area: string) => `<input v-bind="attributes" ${input} /><textarea v-bind="attributes" ${area}></textarea>`;
    expect(() => fixVue(vue(':value="value"', ':value="value"'), field)).not.toThrow();
    expect(() => fixVue(vue(':value="value"', ':modelValue="value"'), field)).toThrow("a textarea's value");
    expect(() => fixVue(vue(':modelValue="value"', ':value="value"'), field)).toThrow("an input's value");
    expect(() => fixSvelte("  function stringifyStyles(styles) {")).toThrow("its style helper");
    expect(() => fixSvelte("<script module2>", "export type P = {};")).toThrow("the module script");
    expect(() => fixSvelte("<i {...attributes} style={css({})}>", '<i {...props.attributes} style={{ a: "b" }}>')).toThrow("a style beside");
    expect(() => fixAngular("@ViewChild(root) root", "const root = useRef<HTMLElement>(null);")).toThrow("an element a part names");
  });
});

describe("spaces", () => {
  it("are only those a source writes out, as in JSX", () => {
    expect(jsxSpaces('<p\n  class="a  b"\n>\n  <b>{x}</b>\n  {" "}\n  <i></i>\n</p>')).toBe(
      '<p\n  class="a  b"\n><b>{x}</b>{" "}<i></i></p>',
    );
  });

  it("stay inside a tag and an expression, whatever these hold", () => {
    const tag = '<a class={x > 1 ? "a > b" : "c"} {href} on:click={(e) => {\n go(e);\n}}>';
    expect(jsxSpaces(`${tag} {a > b ? "} " : c}`)).toBe(`${tag}{a > b ? "} " : c}`);
    expect(jsxSpaces("{{ a }} <b></b>")).toBe("{{ a }}<b></b>");
  });
});

describe("the shared stylesheet", () => {
  it("is every Astro part's styles, and nothing round them", () => {
    const css = styles(astro);
    expect(css).toContain(":where(.tds-message)");
    expect(css).toContain(":where(.tds-diagram-frame)");
    expect(css).not.toMatch(/<\/?style/);
  });

  it("reaches through Angular's own elements, where a rule goes by what is next to or inside what", () => {
    const css = angularStyles(styles(astro));
    expect(css).toContain(":where(.tds-work-item:not([hidden]) ~ .tds-work-item, tds-work-item + tds-work-item > .tds-work-item)");
    expect(css).toContain(":where(.tds-input-box-place:has(> input, > tds-text-field > input))");
    expect(() => angularStyles("")).toThrow("tds-work-item");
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
