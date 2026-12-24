// The settings SKILL.md shows are what an agent copies, so they have to load and to be right as they stand.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { checkMaps } from "../scripts/parts.mjs";

test("the settings in SKILL.md load and pass the skill's own check", async () => {
  const skill = readFileSync(new URL("../SKILL.md", import.meta.url), "utf8");
  const folder = join(mkdtempSync(join(tmpdir(), "skill-")), "figma");
  mkdirSync(folder);
  const file = join(folder, "settings.mjs");
  writeFileSync(file, /```js\n([\s\S]*?)```/.exec(skill)![1]);
  const { default: settings } = await import(/* @vite-ignore */ pathToFileURL(file).href);
  expect(checkMaps(settings.parts)).toEqual([]);
  expect(Object.keys(settings).sort()).toEqual(["build", "dark", "folder", "ground", "out", "parts", "project", "source", "storybook", "version"]);
});

test("SKILL.md says that capitals, or the space between letters, make two text styles of one", () => {
  const skill = readFileSync(new URL("../SKILL.md", import.meta.url), "utf8");
  for (const row of [/^\| `style` \|.*$/m, /^\| … has the text style X.*$/m]) expect(row.exec(skill)![0]).toMatch(/capitals.*space between letters/);
});
