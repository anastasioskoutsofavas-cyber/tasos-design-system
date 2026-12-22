// The release check for the README's own first steps: they are taken from the README as written and followed in an
// empty app, in React and Astro (its three steps), then in Vue, Svelte and Angular (their section's styles and example),
// with only the release's addresses swapped for this build's tarballs.
// Each is type-checked and built. Run after `npm run build`. Exits non-zero, naming each failure.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { publicPackages } from "./packages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const exec = promisify(execFile);
const run = (cmd, args, cwd) => exec(cmd, args, { cwd, maxBuffer: 1e8 }).then((r) => r.stdout);
/** A tool at the version this repository uses, installed or asked for. */
const at = (name) => `${name}@${JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")).version}`;

const readme = readFileSync(join(root, "README.md"), "utf8");
const section = (title) => readme.split(`## ${title}\n`)[1]?.split(/^## /m)[0] ?? "";
/** A section's first code block in a language, without the list's indent. */
function block(language, title = "A first part on a page") {
  const found = new RegExp("```" + language + "\\n([\\s\\S]*?)```").exec(section(title));
  if (!found) throw new Error(`the README's "${title}" has no ${language} block`);
  return found[1].replace(/^ {3}/gm, "");
}

const html = `<!doctype html><html lang="en"><title>app</title><div id="root"></div><script type="module" src="/src/main.tsx"></script></html>`;
const compilerOptions = { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, lib: ["ES2022", "DOM"], types: ["vite/client"] };

const compiled = "In Vue, Svelte and Angular";
/** The styles a compiled framework loads, as the README writes them for Vue. */
const styles = (framework) => block("ts", compiled).replace("@tasos/vue/", `@tasos/${framework}/`);
const css = { "src/env.d.ts": `declare module "*.css";` };

const tmp = mkdtempSync(join(tmpdir(), "smoke-readme-"));
const failures = [];
try {
  const tarballs = {};
  for (const { name, dir } of publicPackages(root)) {
    const [info] = JSON.parse(await run("npm", ["pack", "--json", "--pack-destination", tmp], join(root, dir)));
    tarballs[name.replace("@tasos/", "")] = join(tmp, info.filename);
  }
  const line = [...block("sh").matchAll(/\/tasos-(\w+)-[\d.]+\.tgz/g)].map(([, name]) => name);
  const three = ["tokens", "behaviour", "diagram"];
  const angular = Object.entries(JSON.parse(readFileSync(join(root, "packages/angular/package.json"), "utf8")).devDependencies);
  const installed = (names) => names.map((name) => tarballs[name]);

  const apps = {
    react: {
      install: [...installed(line), ...["react", "react-dom", "vite", "typescript", "@types/react", "@types/react-dom"].map(at)],
      files: {
        "index.html": html,
        "tsconfig.json": JSON.stringify({ compilerOptions, include: ["src"] }),
        "src/Saved.tsx": block("tsx"),
        "src/main.tsx": `${block("ts")}import { createRoot } from "react-dom/client";\nimport { Saved } from "./Saved";\ncreateRoot(document.getElementById("root")!).render(<Saved />);\n`,
      },
      check: ["tsc", "-p", "."],
      build: ["vite", "build", "--logLevel", "error"],
    },
    astro: {
      install: [...installed(line.map((name) => (name === "react" ? "astro" : name))), ...["astro", "@astrojs/check", "typescript"].map(at)],
      files: { "tsconfig.json": `{ "extends": "astro/tsconfigs/strict" }`, "src/pages/index.astro": block("astro") },
      check: ["astro", "check"],
      build: ["astro", "build"],
    },
    vue: {
      install: [...installed([...three, "vue"]), ...["vue", "vite", "@vitejs/plugin-vue", "vue-tsc", "typescript"].map(at)],
      files: {
        ...css,
        "index.html": html.replace(".tsx", ".ts"),
        "tsconfig.json": JSON.stringify({ compilerOptions, include: ["src"] }),
        "vite.config.ts": `import vue from "@vitejs/plugin-vue";\nexport default { plugins: [vue()] };`,
        "src/App.vue": block("vue", compiled),
        "src/main.ts": `import { createApp } from "vue";\n${styles("vue")}import App from "./App.vue";\ncreateApp(App).mount("#root");\n`,
      },
      check: ["vue-tsc", "--noEmit", "-p", "."],
      build: ["vite", "build", "--logLevel", "error"],
    },
    svelte: {
      install: [...installed([...three, "svelte"]), ...["svelte", "vite", "@sveltejs/vite-plugin-svelte", "svelte-check", "typescript"].map(at)],
      files: {
        ...css,
        "index.html": html.replace(".tsx", ".ts"),
        "tsconfig.json": JSON.stringify({ compilerOptions, include: ["src"] }),
        "vite.config.ts": `import { svelte } from "@sveltejs/vite-plugin-svelte";\nexport default { plugins: [svelte()] };`,
        "svelte.config.js": "export default {};",
        "src/App.svelte": block("svelte", compiled),
        "src/main.ts": `import { mount } from "svelte";\n${styles("svelte")}import App from "./App.svelte";\nmount(App, { target: document.getElementById("root")! });\n`,
      },
      check: ["svelte-check", "--tsconfig", "./tsconfig.json", "--threshold", "error"],
      build: ["vite", "build", "--logLevel", "error"],
    },
    angular: {
      install: [...installed([...three, "angular"]), ...angular.filter(([name]) => name !== "@angular/platform-server").map((x) => x.join("@")), at("vite")],
      files: {
        ...css,
        "index.html": html.replace("/src/main.tsx", "/out/main.js").replace('<div id="root"></div>', "<app-root></app-root>"),
        "tsconfig.json": JSON.stringify({
          compilerOptions: { ...compilerOptions, jsx: undefined, types: [], noEmit: false, outDir: "out", rootDir: "src", experimentalDecorators: true, importHelpers: false },
          angularCompilerOptions: { strictTemplates: true },
          files: ["src/main.ts", "src/env.d.ts"],
        }),
        "src/app.ts": block("angular-ts", compiled),
        "src/main.ts": `import "@angular/compiler";\n${styles("angular")}import { provideZonelessChangeDetection } from "@angular/core";\nimport { bootstrapApplication } from "@angular/platform-browser";\nimport { App } from "./app";\nvoid bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });\n`,
      },
      // Angular's own compiler, ahead of time, then Vite on what it wrote.
      check: ["ngc", "-p", "."],
      build: ["vite", "build", "--logLevel", "error"],
    },
  };
  await Promise.all(
    Object.entries(apps).map(async ([framework, app]) => {
      const dir = join(tmp, framework);
      try {
        for (const [path, text] of Object.entries({ "package.json": `{ "private": true, "type": "module" }`, ...app.files })) {
          mkdirSync(join(dir, path, ".."), { recursive: true });
          writeFileSync(join(dir, path), text);
        }
        await run("npm", ["install", "--no-audit", "--no-fund", ...app.install], dir);
        await run("npx", ["--no-install", ...app.check], dir);
        await run("npx", ["--no-install", ...app.build], dir);
        const built = readdirSync(join(dir, "dist"), { recursive: true }).filter((f) => /\.(html|js|css)$/.test(f));
        const text = built.map((f) => readFileSync(join(dir, "dist", f), "utf8")).join("\n");
        const marks = ["vue", "svelte", "angular"].includes(framework) ? ["Which talk?", "Motion", ".tds-question-picker"] : ["Saved your notes", "3 files, 12 lines"];
        for (const mark of [...marks, "--color-ink"]) {
          if (!text.includes(mark)) failures.push(`${framework}: the built page has no ${mark}`);
        }
      } catch (e) {
        failures.push(`${framework}: ${String(e.stdout || "").slice(-1500)}${String(e.stderr || e.message).slice(-1500)}`);
      }
    }),
  );
} catch (e) {
  failures.push(String(e.stderr || e.message || e));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error("smoke-readme: failed\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("smoke-readme: ok");
