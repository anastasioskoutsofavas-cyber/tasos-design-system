// The release check for the compiled packages: from the tarballs alone, a stranger's Vite app in Vue, Svelte and
// Angular draws a link, a question and a footer with its command in a slot, is type-checked, and builds, with
// the parts and their styles in what it built; in Vue and Svelte it is drawn on a server too. Run after `npm run build`. Exits non-zero, naming each failure.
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
const versions = (dir) => JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).devDependencies;
const top = versions(".");

const compilerOptions = { target: "ES2022", module: "ESNext", moduleResolution: "bundler", strict: true, skipLibCheck: true, noEmit: true, lib: ["ES2022", "DOM", "DOM.Iterable"], types: [] };
const options = `[{ value: "a", label: "Apples" }, { value: "b", label: "Bread" }]`;
const html = `<!doctype html><title>app</title><div id="app"></div><app-root></app-root><script type="module" src="./src/main.ts"></script>`;

const apps = {
  vue: {
    needs: { vue: versions("packages/vue").vue, "@vitejs/plugin-vue": top["@vitejs/plugin-vue"], "vue-tsc": versions("packages/vue")["vue-tsc"], typescript: top.typescript },
    server: true,
    check: ["vue-tsc", "--noEmit", "-p", "."],
    files: {
      "vite.config.ts": `import vue from "@vitejs/plugin-vue";\nexport default { plugins: [vue()], ssr: { noExternal: [/^@tasos\\//] } };`,
      "src/env.d.ts": `declare module "*.css";`,
      "src/main.ts": `import { createApp } from "vue";\nimport "@tasos/tokens/tokens.css";\nimport "@tasos/vue/styles.css";\nimport App from "./App.vue";\ncreateApp(App).mount("#app");`,
      "src/server.ts": `import { createSSRApp } from "vue";\nimport { renderToString } from "vue/server-renderer";\nimport App from "./App.vue";\nconsole.log(await renderToString(createSSRApp(App)));`,
      "src/App.vue": `<script setup lang="ts">\nimport { Footer, Link, QuestionPicker } from "@tasos/vue";\nconst options = ${options};\nconst picked = (value: string) => console.log(value);\n</script>\n<template>\n  <QuestionPicker name="q" question="Which?" :options="options" @pick="picked" />\n  <Footer><template #command>git clone <Link href="#code">code</Link></template>stranger-words</Footer>\n</template>`,
    },
  },
  svelte: {
    needs: { svelte: versions("packages/svelte").svelte, "@sveltejs/vite-plugin-svelte": top["@sveltejs/vite-plugin-svelte"], "svelte-check": versions("packages/svelte")["svelte-check"], typescript: top.typescript },
    server: true,
    check: ["svelte-check", "--tsconfig", "./tsconfig.json", "--threshold", "error"],
    files: {
      "vite.config.ts": `import { svelte } from "@sveltejs/vite-plugin-svelte";\nexport default { plugins: [svelte()] };`,
      "svelte.config.js": `export default {};`,
      "src/env.d.ts": `declare module "*.css";`,
      "src/main.ts": `import { mount } from "svelte";\nimport "@tasos/tokens/tokens.css";\nimport "@tasos/svelte/styles.css";\nimport App from "./App.svelte";\nmount(App, { target: document.getElementById("app")! });`,
      "src/server.ts": `import { render } from "svelte/server";\nimport App from "./App.svelte";\nconsole.log(render(App).body);`,
      "src/App.svelte": `<script lang="ts">\n  import { Footer, Link, QuestionPicker } from "@tasos/svelte";\n  const options = ${options};\n</script>\n<QuestionPicker name="q" question="Which?" {options} onPick={(value) => console.log(value)} />\n<Footer><svelte:fragment slot="command">git clone <Link href="#code">code</Link></svelte:fragment>stranger-words</Footer>`,
    },
  },
  angular: {
    needs: Object.fromEntries(Object.entries(versions("packages/angular")).filter(([name]) => name !== "@angular/platform-server")),
    // Angular's own compiler, ahead of time, then Vite on what it wrote.
    check: ["ngc", "-p", "."],
    tsconfig: {
      compilerOptions: { ...compilerOptions, noEmit: false, outDir: "out", rootDir: "src", experimentalDecorators: true, importHelpers: false },
      angularCompilerOptions: { strictTemplates: true },
      files: ["src/main.ts", "src/env.d.ts"],
    },
    html: html.replace("./src/main.ts", "./out/main.js"),
    files: {
      "src/env.d.ts": `declare module "*.css";`,
      "src/main.ts": `import "@angular/compiler";\nimport { Component, provideZonelessChangeDetection, signal } from "@angular/core";\nimport { bootstrapApplication } from "@angular/platform-browser";\nimport "@tasos/tokens/tokens.css";\nimport "@tasos/angular/styles.css";\nimport { Footer, Link, QuestionPicker } from "@tasos/angular";\n@Component({\n  selector: "app-root",\n  imports: [Footer, Link, QuestionPicker],\n  template: \`<tds-question-picker name="q" question="Which?" [options]="options" [onPick]="picked" /><tds-footer [slotCommand]="true"><ng-container ngProjectAs="[command]">git clone <tds-link href="#code">code</tds-link></ng-container>stranger-words</tds-footer>\`,\n})\nexport class App {\n  options = ${options};\n  answer = signal("");\n  picked = (value: string) => this.answer.set(value);\n}\nvoid bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });`,
    },
  },
};

const tmp = mkdtempSync(join(tmpdir(), "smoke-apps-"));
const failures = [];
try {
  const packed = {};
  for (const { name, dir } of publicPackages(root)) {
    const [info] = JSON.parse(await run("npm", ["pack", "--json", "--pack-destination", tmp], join(root, dir)));
    packed[name] = `file:${join(tmp, info.filename)}`;
  }
  await Promise.all(
    Object.entries(apps).map(async ([framework, app]) => {
      const dir = join(tmp, framework);
      try {
        mkdirSync(join(dir, "src"), { recursive: true });
        const own = Object.fromEntries(["tokens", "behaviour", "diagram", framework].map((p) => [`@tasos/${p}`, packed[`@tasos/${p}`]]));
        const files = {
          "package.json": JSON.stringify({ name: `smoke-${framework}`, private: true, type: "module", dependencies: { ...own, ...app.needs, vite: "^8" } }),
          "tsconfig.json": JSON.stringify(app.tsconfig ?? { compilerOptions, include: ["src"] }),
          "index.html": app.html ?? html,
          ...app.files,
        };
        for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
        await run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], dir);
        await run("npx", ["--no-install", ...app.check], dir);
        await run("npx", ["--no-install", "vite", "build", "--logLevel", "error"], dir);
        const built = readdirSync(join(dir, "dist/assets"));
        const text = (end) => built.filter((f) => f.endsWith(end)).map((f) => readFileSync(join(dir, "dist/assets", f), "utf8")).join("\n");
        for (const mark of ["stranger-words", "question-picker-option", "footer-command"]) {
          if (!text(".js").includes(mark)) failures.push(`${framework}: the built app has no ${mark}`);
        }
        if (app.server) {
          await run("npx", ["--no-install", "vite", "build", "--ssr", "src/server.ts", "--outDir", "server", "--logLevel", "error"], dir);
          const drawn = await run("node", ["server/server.js"], dir);
          if (!drawn.includes('data-part="question-picker-option"')) failures.push(`${framework}: drawn on a server, the app has no question`);
        }
        if (!text(".css").includes(".tds-question-picker")) failures.push(`${framework}: the built app has no styles`);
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
  console.error("smoke-apps: failed\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("smoke-apps: ok");
