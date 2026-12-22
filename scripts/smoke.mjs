// The release check: pack each public package as a stranger would get it, install the tarballs into an empty
// project, and check what arrived. Run after `npm run build`. Exits non-zero, naming each failure.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { publicPackages } from "./packages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const packages = publicPackages(root);
const allowed = (path) => ["package.json", "LICENSE", "README.md"].includes(path) || path.startsWith("dist/");
// The shipped files, comments included, are the system's own: none names a site of the owner's.
const foreign = [/\bowner\b/i, /portfolio/i, /\bCV\b/, /case stud/i];
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const tmp = mkdtempSync(join(tmpdir(), "smoke-"));
const failures = [];
try {
  // Every public package is packed: npm's own list of the workspaces that aren't private is the measure.
  const released = JSON.parse(run("npm", ["query", ".workspace:not(:private)"], root)).map((p) => p.name);
  const unpacked = released.filter((name) => !packages.some((p) => p.name === name));
  if (unpacked.length) failures.push(`every public package is packed: not packed: ${unpacked.join(", ")}`);

  const tarballs = [];
  for (const { dir } of packages) {
    const [info] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", tmp], join(root, dir)));
    tarballs.push(join(tmp, info.filename));
    const extra = info.files.map((f) => f.path).filter((p) => !allowed(p));
    if (extra.length) failures.push(`${info.filename} carries files it shouldn't: ${extra.join(", ")}`);
    if (!info.files.some((f) => f.path === "LICENSE")) failures.push(`${info.filename} has no LICENSE`);
    for (const f of info.files) {
      const text = readFileSync(join(root, dir, f.path), "utf8");
      const named = foreign.filter((word) => word.test(text)).map(String);
      if (named.length) failures.push(`the shipped files name no site of the owner's: ${info.name}/${f.path} has ${named.join(", ")}`);
    }
  }

  const app = join(tmp, "app");
  run("mkdir", ["-p", app]);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "smoke-app", private: true, type: "module" }));
  // React and Astro are the app's to install: Node imports only the packages with no CSS, so their peers stay out.
  run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", "--legacy-peer-deps", ...tarballs], app);

  // Installed from the tarballs: every public package is in the app's lockfile, and every @tasos entry there came
  // from a tarball, never from a registry.
  const lock = JSON.parse(readFileSync(join(app, "package-lock.json"), "utf8")).packages;
  const entries = Object.entries(lock).filter(([path]) => path.startsWith("node_modules/@tasos/"));
  for (const name of released) {
    if (!lock[`node_modules/${name}`]) failures.push(`installed from the tarballs: ${name} is not installed`);
  }
  for (const [path, entry] of entries) {
    if (!String(entry.resolved).startsWith("file:")) failures.push(`installed from the tarballs: ${path} came from ${entry.resolved}`);
  }

  // The React package keeps its client directives: a Next server page can draw a part that keeps state, runs an
  // effect or hands an element a handler only through one. Which parts need it is read from their source.
  const sources = join(root, "packages/react/src");
  const clientParts = readdirSync(sources)
    .filter((f) => f.endsWith(".tsx"))
    .filter((f) => /\buse[A-Z]\w*\(|\son[A-Z]\w*=\{/.test(readFileSync(join(sources, f), "utf8")))
    .map((f) => f.replace(/\.tsx$/, ".js"));
  if (!clientParts.includes("ThemeSwitch.js")) failures.push("the client parts are read from the source: ThemeSwitch isn't among them");
  for (const file of clientParts) {
    const built = join(app, "node_modules/@tasos/react/dist", file);
    if (!existsSync(built) || !/^["']use client["']/.test(readFileSync(built, "utf8"))) {
      failures.push(`the React package keeps its client directives: dist/${file} doesn't start with "use client"`);
    }
  }

  // Every export target exists, for the packages Node can't import (their components carry CSS or are .astro).
  for (const name of ["@tasos/react", "@tasos/astro", "@tasos/vue", "@tasos/svelte", "@tasos/angular"]) {
    const dir = join(app, "node_modules", name);
    if (!existsSync(dir)) {
      failures.push(`every export target exists: ${name} is not installed`);
      continue;
    }
    const targets = (value) => (typeof value === "string" ? [value] : Object.values(value).flatMap(targets));
    for (const target of targets(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).exports)) {
      const [folder, rest] = target.split("*");
      const there =
        rest === undefined
          ? existsSync(join(dir, target))
          : existsSync(join(dir, folder)) && readdirSync(join(dir, folder)).some((f) => f.endsWith(rest));
      if (!there) failures.push(`every export target exists: ${name} exports ${target}, which isn't there`);
    }
  }

  writeFileSync(
    join(app, "use.mjs"),
    `
const tokens = await import("@tasos/tokens");
const portrait = await import("@tasos/portrait");
const element = await import("@tasos/portrait/element");
const diagram = await import("@tasos/diagram");
const out = {
  action: tokens.tokens.color.action,
  css: tokens.cssFile().startsWith(":root{"),
  layout: typeof portrait.layout,
  mount: typeof portrait.mountPortrait,
  diagram: diagram.layout({ name: "n", title: "T", steps: [{ name: "A", kind: "tool", lane: 0, x: 0, w: 96 }], lines: [] }).width,
  element: element.WordPortraitElement === undefined,
  cssFile: import.meta.resolve("@tasos/tokens/tokens.css").endsWith("/dist/tokens.css"),
  jsonFile: import.meta.resolve("@tasos/tokens/tokens.json").endsWith("/dist/tokens.json"),
};
try {
  const behaviour = await import("@tasos/behaviour");
  out.theme = typeof behaviour.THEME_SCRIPT === "string" && typeof behaviour.attachThemeSwitch === "function";
} catch {
  out.theme = false;
}
console.log(JSON.stringify(out));
`,
  );
  const got = JSON.parse(run("node", ["use.mjs"], app));
  const want = { action: "#1d7374", css: true, layout: "function", mount: "function", diagram: 96, element: true, cssFile: true, jsonFile: true, theme: true };
  for (const [k, v] of Object.entries(want)) if (got[k] !== v) failures.push(`${k}: got ${JSON.stringify(got[k])}, want ${JSON.stringify(v)}`);
} catch (e) {
  failures.push(String(e.stderr || e.message || e));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error("smoke: failed\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("smoke: ok");
