// What is wrong with the settings, with the code's commit or with the Storybook's age is said before a browser opens, all
// of it at once: a person, or an agent, puts it right in one go.
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { generate, type Settings } from "../scripts/generate.mjs";
import fern from "./other-project/settings.mjs";

let folder: string;
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fern", "-c", "user.email=fern@example.com", ...args], { cwd: folder, stdio: "pipe" });
const put = (name: string, text = "", changed?: number) => {
  mkdirSync(join(folder, name, ".."), { recursive: true });
  writeFileSync(join(folder, name), text);
  if (changed) utimesSync(join(folder, name), changed, changed);
};
/** Fern with these settings, in a repository of its own: what it is told, and never a kit, since its Storybook has no stories. */
const said = (more: object = {}, how?: { check: boolean }) =>
  generate({ ...fern, folder, storybook: join(folder, "storybook"), out: join(folder, "kit"), ...more } as Settings, how).then(
    () => expect.unreachable("It made a kit."),
    (e: Error) => e.message.split("\n"),
  );
const NONE = [expect.stringMatching(/^Button's story, forms-button--small, isn't in the Storybook/), expect.anything(), expect.anything(), expect.stringMatching(/^If it was renamed/)];

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "settings-"));
  put("src/parts.css", ".fern {}");
  put("storybook/index.json", '{ "entries": {} }');
  git("init", "-q");
  git("add", "src");
  git("commit", "-qm", "Fern");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

test("what the settings leave out, or call by another name, is said together", async () => {
  expect(await said({ source: undefined, ground: undefined, font: { "sans-serif": "Inter" } })).toEqual([
    'The settings have no "source" or "ground".',
    expect.stringMatching(/^"font" isn't one of the settings: they are "project", .*"fonts"/),
  ]);
  await expect(generate(undefined as unknown as Settings)).rejects.toThrow(/^The settings file exports nothing by default\. Write: export default \{/);
});

test("a setting of another kind is told what it has to be", async () => {
  expect(await said({ source: "src", ground: { paper: "page", ink: "copy", dark: "night" }, dark: "dark", parts: [] })).toEqual([
    '"source" in the settings has to be a list of the folders the kit describes, such as ["src"].',
    '"dark" in the settings has to be what turns the dark theme on: { attribute: "data-mode", on: "night" }, { class: "dark" }, or "computer" when only the computer\'s own setting does.',
    expect.stringMatching(/^"ground" in the settings has to be .*dark: \{ paper: /),
    '"parts" in the settings has to be a list with a map for each part.',
  ]);
});

test("a folder of source that isn't there, or that git keeps nothing in, is named: no commit holds it", async () => {
  put(".gitignore", "made\n");
  put("made/parts.css");
  expect((await said({ source: ["src", "srcc", "made"] })).slice(0, 2)).toEqual([
    `"source" in the settings names srcc, and there is nothing by that name in ${folder}.`,
    '"source" in the settings names made, and git keeps nothing in it, so no commit would hold it. Name the folder the code is written in.',
  ]);
  expect(await said({ folder: join(folder, "gone") })).toContain(`"folder" in the settings is ${join(folder, "gone")}, and there is no such folder.`);
});

test("code that isn't in a commit stops a kit, which names its commit; a check goes on to the rest", async () => {
  put("src/new.css", "", Date.now() / 1000 - 100);
  expect(await said()).toEqual(["The code has changes that aren't in a commit, so the kit couldn't say which code it describes:", "?? src/new.css", ...NONE]);
  expect(await said({}, { check: true })).toEqual(NONE);
});

test("a project git knows nothing of can't be named by a commit, and git says why", async () => {
  rmSync(join(folder, ".git"), { recursive: true });
  expect((await said())[0]).toMatch(/^The kit names the commit it describes, and git can't say which that is: not a git repository/);
  expect(await said({}, { check: true })).toEqual(NONE);
});

test("a Storybook is older than the code when a file changed after it was built, not when the commit came after", async () => {
  const now = Date.now() / 1000;
  put("src/parts.css", ".fern {}", now - 100);
  put("storybook/index.json", '{ "entries": {} }', now - 50);
  expect(await said()).toEqual(NONE);
  put("src/parts.css", ".fern {}", now - 20);
  expect(await said({ build: "npm run stories" })).toEqual(["The Storybook is older than the code: src/parts.css changed after it was built. Run: npm run stories"]);
});

test("a folder of source may be named by its whole path, as the repository and the kit's folder are", async () => {
  expect(await said({ source: [join(folder, "src")] })).toEqual(NONE);
});

test("a kit inside its own source isn't code: the next one asks for no commit of it, and no new build", async () => {
  git("add", ".");
  git("commit", "-qm", "All of it");
  put("kit/kit.json", '{ "format": 2, "components": [] }', Date.now() / 1000 + 100);
  expect(await said({ source: ["."] })).toEqual(NONE);
  expect(await said({ source: ["src/"] })).toEqual(NONE);
});

test("a check leaves git's own files as they are, too", async () => {
  const index = join(folder, ".git", "index");
  const was = statSync(index).ino;
  expect(await said({}, { check: true })).toEqual(NONE);
  expect(statSync(index).ino).toBe(was);
});

test("an address without http:// isn't taken for a folder, and one that can't be reached says why", async () => {
  expect(await said({ storybook: "localhost:6006" })).toEqual([expect.stringMatching(/"storybook" in the settings.*http:\/\/localhost:6006/)]);
  const server = createServer((_, answer) => void answer.end("{}"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    // One is running there, and what it speaks isn't https.
    expect(await said({ storybook: `https://127.0.0.1:${(server.address() as AddressInfo).port}/` })).toEqual([expect.stringMatching(/ssl|tls/i)]);
  } finally {
    server.close();
  }
});

test("a Storybook that can't list its stories is told in its own words: one file with a mistake in it stops them all", async () => {
  const server = createServer((_, answer) => void answer.writeHead(500).end("Error: Unable to index ./src/Button.stories.tsx:\n  SyntaxError: Unexpected token (3:1)"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    expect((await said({ storybook: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` })).join("\n")).toMatch(/can't list its stories.*Button\.stories\.tsx.*Unexpected token/s);
  } finally {
    server.close();
  }
});

const script = fileURLToPath(new URL("../scripts/generate.mjs", import.meta.url));
/** The command itself, as a person runs it: how it ended and what it said. A busy computer starts it slowly. */
const run = (...args: string[]) =>
  promisify(execFile)(process.execPath, [script, ...args], { cwd: folder }).then(({ stderr }) => ({ status: 0, stderr }), (e) => ({ status: e.code as number, stderr: e.stderr as string }));
const SLOW = { timeout: 30_000 };

test("run with nothing, or with something it doesn't know, it says how to run it and makes nothing", SLOW, async () => {
  put("settings.mjs", "throw new Error('It read the settings.')");
  const said = await Promise.all([[], ["--check"], ["settings.mjs", "--chek"], ["settings.mjs", "other.mjs"]].map((args) => run(...args)));
  for (const { status, stderr } of said) {
    expect(stderr).toMatch(/node generate\.mjs settings\.mjs.*--check/);
    expect(stderr).not.toContain("It read the settings.");
    expect(status).toBe(1);
  }
  expect(said[2].stderr).toContain('"--chek"');
});

test("settings that can't be read say where they go wrong", SLOW, async () => {
  put("settings.mjs", "export default {\n  project: 'fern',\n  parts: [{ looks: { Theme } }],\n};\n");
  expect((await run("settings.mjs")).stderr).toMatch(/settings\.mjs can't be read.*Theme is not defined\n.*settings\.mjs:3/s);
  put("settings.mjs", "export default {\n  project: 'fern'\n  parts: [],\n};\n");
  expect((await run("--check", "settings.mjs")).stderr).toMatch(/settings\.mjs can't be read.*settings\.mjs:3.*SyntaxError/s);
});

test("run through a link to the skill's folder, as an installer may leave it, it runs all the same", SLOW, async () => {
  symlinkSync(fileURLToPath(new URL("..", import.meta.url)), join(folder, "skill"));
  const linked = promisify(execFile)(process.execPath, [join(folder, "skill", "scripts", "generate.mjs")], { cwd: folder });
  await expect(linked).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining("node generate.mjs settings.mjs") });
});
