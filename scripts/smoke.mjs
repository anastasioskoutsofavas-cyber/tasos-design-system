// The release check: pack each package as a stranger would get it, install the tarballs into an empty project, and
// use them from Node. Run after `npm run build`. Exits non-zero on any failure.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const packages = ["tokens", "portrait"];
const allowed = (path) => ["package.json", "LICENSE", "README.md"].includes(path) || path.startsWith("dist/");
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const tmp = mkdtempSync(join(tmpdir(), "smoke-"));
const failures = [];
try {
  const tarballs = [];
  for (const name of packages) {
    const [info] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", tmp], join(root, "packages", name)));
    tarballs.push(join(tmp, info.filename));
    const extra = info.files.map((f) => f.path).filter((p) => !allowed(p));
    if (extra.length) failures.push(`${info.filename} carries files it shouldn't: ${extra.join(", ")}`);
    if (!info.files.some((f) => f.path === "LICENSE")) failures.push(`${info.filename} has no LICENSE`);
  }

  const app = join(tmp, "app");
  run("mkdir", ["-p", app]);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "smoke-app", private: true, type: "module" }));
  run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", ...tarballs], app);
  writeFileSync(
    join(app, "use.mjs"),
    `
const tokens = await import("@tasos/tokens");
const portrait = await import("@tasos/portrait");
const element = await import("@tasos/portrait/element");
const out = {
  action: tokens.tokens.color.action,
  css: tokens.cssFile().startsWith(":root{"),
  layout: typeof portrait.layout,
  element: element.WordPortraitElement === undefined,
  cssFile: import.meta.resolve("@tasos/tokens/tokens.css").endsWith("/dist/tokens.css"),
  jsonFile: import.meta.resolve("@tasos/tokens/tokens.json").endsWith("/dist/tokens.json"),
};
console.log(JSON.stringify(out));
`,
  );
  const got = JSON.parse(run("node", ["use.mjs"], app));
  const want = { action: "#1d7374", css: true, layout: "function", element: true, cssFile: true, jsonFile: true };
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
