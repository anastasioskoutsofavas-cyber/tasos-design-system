// The release check for the README's own first steps: its three steps, taken from the README as written, are followed
// in an empty React app and an empty Astro site, with only the release's addresses swapped for this build's tarballs.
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
const steps = readme.split("## A first part on a page")[1]?.split(/^## /m)[0] ?? "";
/** The first code block in a language, without the list's indent. */
function block(language) {
  const found = new RegExp("```" + language + "\\n([\\s\\S]*?)```").exec(steps);
  if (!found) throw new Error(`the README's first steps have no ${language} block`);
  return found[1].replace(/^ {3}/gm, "");
}

const html = `<!doctype html><html lang="en"><title>app</title><div id="root"></div><script type="module" src="/src/main.tsx"></script></html>`;
const compilerOptions = { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, lib: ["ES2022", "DOM"], types: ["vite/client"] };

const tmp = mkdtempSync(join(tmpdir(), "smoke-readme-"));
const failures = [];
try {
  const tarballs = {};
  for (const { name, dir } of publicPackages(root)) {
    const [info] = JSON.parse(await run("npm", ["pack", "--json", "--pack-destination", tmp], join(root, dir)));
    tarballs[name.replace("@tasos/", "")] = join(tmp, info.filename);
  }
  const line = [...block("sh").matchAll(/\/tasos-(\w+)-[\d.]+\.tgz/g)].map(([, name]) => name);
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
        for (const mark of ["Saved your notes", "3 files, 12 lines", "--color-ink"]) {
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
