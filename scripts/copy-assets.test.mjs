import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("copies a package's files of one kind, those in its folders too, and takes away what the source no longer has", () => {
  const dir = mkdtempSync(join(tmpdir(), "copy-assets-"));
  const [from, to] = [join(dir, "src"), join(dir, "dist")];
  for (const d of [join(from, "pieces"), join(to, "pieces")]) mkdirSync(d, { recursive: true });
  for (const f of ["A.astro", "pieces/B.astro", "notes.md"]) writeFileSync(join(from, f), f);
  for (const f of ["Old.astro", "pieces/Old.astro", "kept.js"]) writeFileSync(join(to, f), f);
  execFileSync("node", [join(import.meta.dirname, "copy-assets.mjs"), from, to, ".astro"]);
  const there = (f) => existsSync(join(to, f));
  assert.deepEqual(["A.astro", "pieces/B.astro", "kept.js"].map(there), [true, true, true]);
  assert.deepEqual(["Old.astro", "pieces/Old.astro", "notes.md"].map(there), [false, false, false]);
});
