// The tools come from Nostos at one version, with a fingerprint: what is fetched is that file or nothing, once.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { SKILL, getTools } from "../tools.mjs";

let root: string;
let server: Server;
let served: Record<string, Buffer>;
let asked: string[];
const address = (name: string) => `http://localhost:${(server.address() as AddressInfo).port}/${name}`;
const skill = (file = "") => join(root, SKILL, file);

/** A release's zip, with these files in the skill's folder. */
function release(name: string, files: Record<string, string>) {
  const at = mkdtempSync(join(tmpdir(), "release-"));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(at, "figma-design-system", file)), { recursive: true });
    writeFileSync(join(at, "figma-design-system", file), text);
  }
  execFileSync("zip", ["-q", "-r", "skill.zip", "figma-design-system"], { cwd: at });
  served[name] = readFileSync(join(at, "skill.zip"));
  return { root, from: address(name), sha256: createHash("sha256").update(served[name]).digest("hex") };
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "system-"));
  [served, asked] = [{}, []];
  server = createServer((req, res) => {
    const name = req.url!.slice(1);
    asked.push(name);
    res.writeHead(name in served ? 200 : 404).end(served[name]);
  });
  await new Promise<void>((done) => server.listen(0, done));
});
afterEach(() => void server.close());

test("the skill is put where an agent looks for it", async () => {
  await getTools(release("one.zip", { "SKILL.md": "how", "scripts/generate.mjs": "make" }));
  expect(SKILL).toBe(".claude/skills/figma-design-system");
  expect(readFileSync(skill("SKILL.md"), "utf8")).toBe("how");
  expect(readFileSync(skill("scripts/generate.mjs"), "utf8")).toBe("make");
  expect(readdirSync(dirname(skill()))).toEqual(["figma-design-system"]);
});

test("once it is there, nothing is fetched again", async () => {
  const one = release("one.zip", { "SKILL.md": "how" });
  await getTools(one);
  await getTools(one);
  expect(asked).toEqual(["one.zip"]);
});

test("another version takes the place of the whole folder", async () => {
  await getTools(release("one.zip", { "SKILL.md": "how", "scripts/gone.mjs": "old" }));
  await getTools(release("two.zip", { "SKILL.md": "how, better" }));
  expect(readFileSync(skill("SKILL.md"), "utf8")).toBe("how, better");
  expect(existsSync(skill("scripts"))).toBe(false);
});

test("a file with another fingerprint is refused, and what was there stays", async () => {
  await getTools(release("one.zip", { "SKILL.md": "how" }));
  const two = release("two.zip", { "SKILL.md": "something else" });
  await expect(getTools({ ...two, sha256: "0".repeat(64) })).rejects.toThrow(/fingerprint/);
  expect(readFileSync(skill("SKILL.md"), "utf8")).toBe("how");
  expect(readdirSync(dirname(skill()))).toEqual(["figma-design-system"]);
});

test("a skill of that name which someone put there is left alone", async () => {
  mkdirSync(skill(), { recursive: true });
  writeFileSync(skill("SKILL.md"), "mine");
  await expect(getTools(release("one.zip", { "SKILL.md": "how" }))).rejects.toThrow(/\.claude\/skills\/figma-design-system.*move it/);
  expect(readFileSync(skill("SKILL.md"), "utf8")).toBe("mine");
  expect(asked).toEqual([]);
});

test("an address that doesn't answer, or has no such file, is named", async () => {
  const one = release("one.zip", { "SKILL.md": "how" });
  await expect(getTools({ ...one, from: address("gone.zip") })).rejects.toThrow(/gone\.zip.*404/);
  await expect(getTools({ ...one, from: "http://localhost:1/one.zip" })).rejects.toThrow(/localhost:1\/one\.zip/);
  expect(existsSync(skill())).toBe(false);
});
