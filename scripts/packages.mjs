// The repository's workspaces, as the root manifest lists them, and the ones it releases: every workspace package
// that isn't private. The release check packs these, and the release job attaches them, so a new public package is
// released without either being told. Run directly, it prints each public package's folder, one per line.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));

/** Every workspace's folder, relative to the root, in the order the root manifest lists them. */
export function workspaceDirs(root) {
  return read(join(root, "package.json")).workspaces.flatMap((pattern) =>
    pattern.endsWith("/*")
      ? readdirSync(join(root, pattern.slice(0, -2)), { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => `${pattern.slice(0, -2)}/${d.name}`)
      : [pattern],
  );
}

/** The workspace packages that aren't private, in workspace order. */
export function publicPackages(root) {
  return workspaceDirs(root)
    .map((dir) => ({ dir, manifest: read(join(root, dir, "package.json")) }))
    .filter(({ manifest }) => !manifest.private)
    .map(({ dir, manifest }) => ({ name: manifest.name, dir }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const { dir } of publicPackages(fileURLToPath(new URL("..", import.meta.url)))) console.log(dir);
}
