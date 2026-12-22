// The code a part's page shows: every case of every part, in every framework that has it, is code its own compiler takes.
import * as astro from "@astrojs/compiler-rs";
import { parseTemplate } from "@angular/compiler";
import { cases, type Case, type Part } from "@tasos/cases";
import { compile } from "svelte/compiler";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { compileScript, compileTemplate, parse } from "vue/compiler-sfc";
import { system } from "../src/system.js";
import { usage } from "../src/usage.js";

const of = (part: Part, name: string) => (cases[part] as Case[]).find((c) => c.name === name)!;
const all = system.flatMap(({ part, frameworks }) => frameworks.flatMap((framework) => cases[part].map((c: Case) => ({ part, framework, c }))));

/** What a framework's compiler has against some code. */
const faults = {
  astro: async (code: string) => (await astro.transform(code, { filename: "Example.astro" })).diagnostics?.map((d: { text: string }) => d.text) ?? [],
  react: (code: string) =>
    ts.transpileModule(code, { fileName: "Example.tsx", reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.ReactJSX } }).diagnostics!.map((d) => String(d.messageText)),
  vue: (code: string) => {
    const { descriptor, errors } = parse(code);
    const script = compileScript(descriptor, { id: "x" });
    const made = compileTemplate({ id: "x", filename: "Example.vue", source: descriptor.template!.content, compilerOptions: { bindingMetadata: script.bindings } });
    return [...errors, ...made.errors].map(String);
  },
  svelte: (code: string) => (compile(code, { filename: "Example.svelte" }), []),
  angular: (code: string) => {
    const { diagnostics } = ts.transpileModule(code, { reportDiagnostics: true, compilerOptions: { experimentalDecorators: true } });
    const template = code.match(/template: `([\s\S]*?)`,?\n/)![1];
    return [...diagnostics!.map((d) => String(d.messageText)), ...(parseTemplate(template, "x.html").errors ?? []).map(String)];
  },
};

describe("the code shown", () => {
  it("compiles, for every case in every framework", async () => {
    const bad: string[] = [];
    for (const { part, framework, c } of all) {
      const code = usage(part, c, framework);
      try {
        const found = await faults[framework](code);
        if (found.length) bad.push(`${framework} ${part}/${c.name}: ${found[0]}\n${code}`);
      } catch (e) {
        bad.push(`${framework} ${part}/${c.name}: ${e}\n${code}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("fits a page: no line over 120 letters and no example over 60 lines", () => {
    const long = all.filter(({ part, framework, c }) => {
      const lines = usage(part, c, framework).split("\n");
      return lines.length > 60 || lines.some((l) => l.length > 120);
    });
    expect(long.map(({ part, framework, c }) => `${framework} ${part}/${c.name}`)).toEqual([]);
  });

  it("is written as each framework writes it", () => {
    const glyph = of("glyph", "message");
    expect(usage("glyph", glyph, "astro")).toBe('---\nimport Glyph from "@tasos/astro/Glyph.astro";\n---\n<Glyph kind="message" />\n');
    expect(usage("glyph", glyph, "react")).toBe('import { Glyph } from "@tasos/react";\n\nexport const Example = () => (\n  <Glyph kind="message" />\n);\n');
    expect(usage("glyph", glyph, "vue")).toBe('<script setup>\nimport { Glyph } from "@tasos/vue";\n</script>\n\n<template>\n  <Glyph kind="message" />\n</template>\n');
    expect(usage("glyph", glyph, "svelte")).toBe('<script>\n  import { Glyph } from "@tasos/svelte";\n</script>\n\n<Glyph kind="message" />\n');
    expect(usage("glyph", glyph, "angular")).toBe(
      'import { Component } from "@angular/core";\nimport { Glyph } from "@tasos/angular";\n\n@Component({\n  selector: "app-example",\n  imports: [Glyph],\n  template: `\n    <tds-glyph kind="message" />\n  `,\n})\nexport class Example {}\n',
    );
  });

  it("puts words in a slot, by its name, and the parts among them", () => {
    const footer = of("footer", "full");
    expect(usage("footer", footer, "astro")).toContain('<Fragment slot="command">git clone <Link href="#code">code.example/notes</Link></Fragment>');
    expect(usage("footer", footer, "react")).toContain('command={<>git clone <Link href="#code">code.example/notes</Link></>}');
    expect(usage("footer", footer, "react")).toContain('import { Footer, Link } from "@tasos/react";');
    expect(usage("footer", footer, "vue")).toContain('<template #command>git clone <Link href="#code">code.example/notes</Link></template>');
    expect(usage("footer", footer, "svelte")).toContain('<svelte:fragment slot="command">git clone <Link href="#code">code.example/notes</Link></svelte:fragment>');
    expect(usage("footer", footer, "angular")).toContain('<ng-container command>git clone <tds-link href="#code">code.example/notes</tds-link></ng-container>');
    expect(usage("footer", footer, "angular")).toContain('[slotCommand]="true"');
  });

  it("keeps a part's data in a constant, and long data in a file of its own", () => {
    const plain = of("question-picker", "plain");
    expect(usage("question-picker", plain, "react")).toMatch(/const options = \[\n {2}\{ value: /);
    expect(usage("question-picker", plain, "vue")).toContain(':options="options"');
    expect(usage("question-picker", plain, "svelte")).toContain("{options}");
    expect(usage("question-picker", plain, "angular")).toContain('[options]="options"');
    const portrait = cases["word-portrait"][0] as Case;
    expect(usage("word-portrait", portrait, "astro")).toMatch(/import \{ .*grid.* \} from "\.\/word-portrait\.js";/);
    expect(usage("diagram", of("diagram", "lanes"), "vue")).toContain('import { spec } from "./diagram.js";');
  });

  it("uses each framework's own name for the same thing", () => {
    const heading = of("title-bar", "heading");
    expect(usage("title-bar", heading, "react")).toContain('as="h3"');
    expect(usage("title-bar", heading, "vue")).toContain('tag="h3"');
    const field = cases["text-field"].find((c: Case) => c.value !== undefined) as Case;
    expect(usage("text-field", field, "react")).toContain("defaultValue=");
    expect(usage("text-field", field, "svelte")).toContain(" value=");
  });

  it("answers a terminal's questions, where nothing is asked yet", () => {
    const talk = of("terminal", "empty");
    expect(usage("terminal", talk, "react")).toContain("createTerminal({");
    expect(usage("terminal", talk, "react")).toContain("store={store}");
    expect(usage("terminal", talk, "astro")).toContain('document.addEventListener("tds:ask"');
  });

  it("keeps the space a slot starts with, in Svelte too", () => {
    expect(usage("footer", of("footer", "full"), "svelte")).toContain('<svelte:fragment slot="comment">{" "}# the code');
  });

  it("gives a terminal the reply for an answer that fails", () => {
    expect(usage("terminal", of("terminal", "empty"), "react")).toContain("lost: {");
  });

  it("says what a diagram's data is, where the file is TypeScript", () => {
    for (const framework of ["astro", "react", "angular"] as const) expect(usage("diagram", of("diagram", "plain"), framework)).toContain("spec: DiagramSpec = {");
    expect(usage("diagram", of("diagram", "plain"), "vue")).not.toContain("DiagramSpec");
  });

  it("tells an Angular part only of the slots it asks about", () => {
    expect(usage("footer", of("footer", "full"), "angular")).toContain('[slotCommand]="true"');
    expect(usage("question-picker", of("question-picker", "plain"), "angular")).not.toContain("[slotQuestion]");
  });

  it("answers in every terminal that takes a line, with the conversation it starts from", () => {
    const answered = usage("terminal", of("terminal", "answered"), "react");
    expect(answered).toMatch(/createTerminal\(\{\n {2}turns,/);
    expect(answered).toContain("store={store}");
    expect(answered).not.toContain("turns={");
    expect(usage("terminal", of("terminal", "answered"), "astro")).toContain("tds:ask");
    expect(usage("terminal", of("terminal", "instead"), "astro")).not.toContain("tds:ask");
  });
});
