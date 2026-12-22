// Compiles every part's source to Vue, Svelte and Angular, into each package's src/ (which git ignores), with the
// package's index and the shared stylesheet. Nothing it writes is edited by hand. Run by `npm run build`.
import { componentToAngular, componentToSvelte, componentToVue, parseJsx } from "@builder.io/mitosis";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fixAngular } from "./angular-fixups.mjs";
import { compiled, pascal } from "./parts.mjs";
import { jsxSpaces } from "./spaces.mjs";
import { stateTypes } from "./state-types.mjs";
import { angularStyles, styles } from "./styles.mjs";
import { fixSvelte } from "./svelte-fixups.mjs";
import { fixVue } from "./vue-fixups.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const by = (name, more = "") => `Compiled by Mitosis 0.14.4 from ${name}.lite.tsx${more}. Don't edit it: edit its source.`;

export const targets = {
  vue: {
    file: (name) => `${name}.vue`,
    compile: componentToVue({ typescript: true, api: "composition" }),
    finish: (code, name, source) => `<!-- ${by(name, ", with one fix-up step")} -->\n${fixVue(code.replace(/^<template>[\s\S]*^<\/template>/m, jsxSpaces), source)}`,
    index: (name) => `export { default as ${name} } from "./${name}.vue";`,
  },
  svelte: {
    file: (name) => `${name}.svelte`,
    compile: componentToSvelte({ typescript: true }),
    finish: (code, name, source) => `<!-- ${by(name, ", in Svelte 4's syntax, with one fix-up step")} -->\n${fixSvelte(code.replace(/(?<=<\/script>\n)(?![\s\S]*<\/script>)[\s\S]+$/, jsxSpaces), source)}`,
    index: (name) => `export { default as ${name} } from "./${name}.svelte";`,
  },
  angular: {
    file: (name) => `${name}.ts`,
    compile: componentToAngular({ typescript: true, standalone: true }),
    finish: (code, name, source) => `// ${by(name, ", with one fix-up step")}\n${fixAngular(code.replace(/(?<=template: `)[\s\S]*?(?=`,\n\s*styles:)/, jsxSpaces), source)}`,
    index: (name) => `export { default as ${name} } from "./${name}.js";`,
  },
};

/** Compiles one part to one framework; throws, naming both, if Mitosis can't, or says its output isn't sound. */
export function compilePart(framework, name) {
  const path = join(here, "src", `${name}.lite.tsx`);
  const { compile, finish } = targets[framework];
  const said = [];
  const warn = console.warn;
  console.warn = (...words) => said.push(words.map(String).join(" "));
  try {
    const source = readFileSync(path, "utf8");
    const code = compile({ component: parseJsx(source, { typescript: true }), path });
    if (said.length) throw new Error(said.join("\n").slice(0, 600));
    return finish(stateTypes(framework, code), name, source);
  } catch (error) {
    throw new Error(`Mitosis can't compile ${name} to ${framework}: ${error.message}`, { cause: error });
  } finally {
    console.warn = warn;
  }
}

/** Writes every part to every framework's folder, and returns the parts' names. */
export function generate(outDirs) {
  const css = styles(join(here, "../astro/src"));
  for (const [framework, dir] of Object.entries(outDirs)) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const names = compiled.map(pascal);
    for (const name of names) writeFileSync(join(dir, targets[framework].file(name)), compilePart(framework, name));
    writeFileSync(join(dir, "index.ts"), `${names.map(targets[framework].index).join("\n")}\n`);
    writeFileSync(join(dir, "styles.css"), framework === "angular" ? angularStyles(css) : css);
  }
  return [...compiled];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = (framework) => join(here, "..", framework, "src");
  const parts = generate({ vue: src("vue"), svelte: src("svelte"), angular: src("angular") });
  console.log(`compiled ${parts.length} parts to Vue, Svelte and Angular`);
}
