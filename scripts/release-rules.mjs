// Two rules a release depends on, checked on every pull request and again before a release is published:
// - every released package's version is the tag's (a tag v0.3.0 must not publish tarballs that still say 0.2.0);
// - a workspace package that depends on another asks for it by "*", and the lockfile links it to the workspace, so a
//   version bump can never send npm to the public registry for a name it should find here.
// Usage: node scripts/release-rules.mjs [tag]. Exits non-zero, naming each problem, if a rule is broken.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The problems with releasing these packages under this tag: none if every version is the tag's. */
export function versionProblems(tag, manifests) {
  const match = /^v(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(tag);
  if (!match) return [`"${tag}" is not a version tag (v1.2.3)`];
  return manifests.filter((m) => m.version !== match[1]).map((m) => `${m.name} is ${m.version}, but the tag is ${tag}`);
}

/** The problems with how workspace packages reach each other: none if every one is asked for by "*" and linked. */
export function workspaceProblems(manifests, lock) {
  const names = new Set(manifests.map((m) => m.name));
  const problems = [];
  for (const m of manifests) {
    for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      for (const [dep, range] of Object.entries(m[field] ?? {})) {
        if (names.has(dep) && range !== "*") {
          problems.push(`${m.name} asks for ${dep} "${range}": use "*", so it always resolves to the workspace`);
        }
      }
    }
  }
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    const name = path.split("node_modules/").at(-1);
    if (path.includes("node_modules/") && names.has(name) && entry.link !== true) {
      problems.push(`${path} is not a link to the workspace`);
    }
  }
  return problems;
}

/** Every workspace package's manifest, read from the root manifest's workspaces. */
function workspaceManifests(root) {
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const dirs = read(join(root, "package.json")).workspaces.flatMap((pattern) =>
    pattern.endsWith("/*")
      ? readdirSync(join(root, pattern.slice(0, -2)), { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => join(pattern.slice(0, -2), d.name))
      : [pattern],
  );
  return dirs.map((dir) => read(join(root, dir, "package.json")));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const manifests = workspaceManifests(root);
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const tag = process.argv[2];
  const problems = [
    ...workspaceProblems(manifests, lock),
    ...(tag ? versionProblems(tag, manifests.filter((m) => !m.private)) : []),
  ];
  for (const p of problems) console.error(`release rules: ${p}`);
  if (problems.length) process.exit(1);
  console.log(`release rules: ok${tag ? ` for ${tag}` : ""}`);
}
