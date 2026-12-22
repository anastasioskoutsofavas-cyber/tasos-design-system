// publicPackages, tested on a made-up repository and then on this one.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publicPackages } from "./packages.mjs";

/** A repository with these workspaces, each { dir, name, private? }. */
function repo(workspaces, packages) {
  const root = mkdtempSync(join(tmpdir(), "packages-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "root", private: true, workspaces }));
  for (const p of packages) {
    mkdirSync(join(root, p.dir), { recursive: true });
    writeFileSync(join(root, p.dir, "package.json"), JSON.stringify({ name: p.name, version: "1.0.0", private: p.private }));
  }
  return root;
}

test("the public packages, in the workspaces' order, without the private ones", () => {
  const root = repo(
    ["packages/zeta", "packages/alpha", "packages/cases", "website"],
    [
      { dir: "packages/zeta", name: "@sys/zeta" },
      { dir: "packages/alpha", name: "@sys/alpha" },
      { dir: "packages/cases", name: "@sys/cases", private: true },
      { dir: "website", name: "@sys/website", private: true },
    ],
  );
  try {
    assert.deepEqual(publicPackages(root), [
      { name: "@sys/zeta", dir: "packages/zeta" },
      { name: "@sys/alpha", dir: "packages/alpha" },
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a workspace pattern ending in /* takes every folder under it", () => {
  const root = repo(["packages/*"], [
    { dir: "packages/b", name: "@sys/b" },
    { dir: "packages/a", name: "@sys/a" },
  ]);
  try {
    assert.deepEqual(publicPackages(root).map((p) => p.name).sort(), ["@sys/a", "@sys/b"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("this repository releases its nine packages", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  assert.deepEqual(publicPackages(root).map((p) => p.name), [
    "@tasos/tokens",
    "@tasos/behaviour",
    "@tasos/diagram",
    "@tasos/portrait",
    "@tasos/react",
    "@tasos/astro",
    "@tasos/vue",
    "@tasos/svelte",
    "@tasos/angular",
  ]);
});
