// The release rules, tested on made-up manifests and then on this repository as it stands.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { versionProblems, workspaceProblems } from "./release-rules.mjs";

const pkg = (name, version, dependencies = {}) => ({ name, version, dependencies });

test("a tag matching every package's version passes", () => {
  assert.deepEqual(versionProblems("v1.4.0", [pkg("@sys/a", "1.4.0"), pkg("@sys/b", "1.4.0")]), []);
});

test("a tag ahead of a package's version names that package", () => {
  assert.deepEqual(versionProblems("v1.5.0", [pkg("@sys/a", "1.5.0"), pkg("@sys/b", "1.4.0")]), [
    "@sys/b is 1.4.0, but the tag is v1.5.0",
  ]);
});

test("a tag that isn't a version is refused", () => {
  assert.deepEqual(versionProblems("latest", [pkg("@sys/a", "1.4.0")]), ['"latest" is not a version tag (v1.2.3)']);
});

test("a dependency on a workspace package by version number is refused: a bump would send npm to the registry", () => {
  const manifests = [pkg("@sys/a", "1.4.0"), pkg("site", "0.0.0", { "@sys/a": "1.4.0" })];
  assert.deepEqual(workspaceProblems(manifests, { packages: {} }), [
    'site asks for @sys/a "1.4.0": use "*", so it always resolves to the workspace',
  ]);
});

test("a workspace package installed from anywhere but the workspace is refused", () => {
  const manifests = [pkg("@sys/a", "1.4.0"), pkg("site", "0.0.0", { "@sys/a": "*" })];
  const lock = { packages: { "node_modules/@sys/a": { version: "1.4.0", resolved: "https://registry.example/a.tgz" } } };
  assert.deepEqual(workspaceProblems(manifests, lock), ["node_modules/@sys/a is not a link to the workspace"]);
});

test("workspace dependencies by * and linked in the lockfile pass", () => {
  const manifests = [pkg("@sys/a", "1.4.0"), pkg("site", "0.0.0", { "@sys/a": "*" })];
  const lock = { packages: { "node_modules/@sys/a": { resolved: "packages/a", link: true } } };
  assert.deepEqual(workspaceProblems(manifests, lock), []);
});

const script = fileURLToPath(new URL("./release-rules.mjs", import.meta.url));

test("this repository's packages reach each other through the workspace", () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, [script], { stdio: "pipe" }));
});

test("this repository refuses a tag its packages don't carry", () => {
  assert.throws(() => execFileSync(process.execPath, [script, "v99.0.0"], { stdio: "pipe" }));
});
