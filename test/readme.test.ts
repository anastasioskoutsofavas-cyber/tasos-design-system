// The README's install line for each framework's package installs every package its components import. The
// framework packages keep the packages of ours they import as optional peers, so npm never fetches a name of ours
// from the public registry: npm leaves optional peers out, and a line with the framework's package alone gives a site
// that can't build.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { levels } from "@tasos/cases";
import { describe, expect, it } from "vitest";
import { compiled } from "../packages/mitosis/parts.mjs";

const root = join(import.meta.dirname, "..");
const readme = readFileSync(join(root, "README.md"), "utf8");

/** The packages the README's install block under a package's heading installs, by the release tarballs it names. */
function installed(name: string): string[] {
  const heading = readme.indexOf("**`" + name + "`**");
  const block = readme.slice(heading).match(/```sh\n([\s\S]*?)```/);
  return [...(block?.[1] ?? "").matchAll(/\/tasos-([a-z]+)-\d+\.\d+\.\d+\.tgz/g)].map((m) => `@tasos/${m[1]}`);
}

/** The @tasos packages a package's own source imports. */
function imported(dir: string): string[] {
  const src = join(root, "packages", dir, "src");
  const files = readdirSync(src, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  const text = files.map((f) => readFileSync(join(f.parentPath, f.name), "utf8")).join("\n");
  return [...new Set([...text.matchAll(/["'](@tasos\/[a-z]+)(?:\/[^"']*)?["']/g)].map((m) => m[1]))];
}

describe("the README's install lines", () => {
  it.each(["react", "astro", "diagram", "behaviour"])("@tasos/%s's line installs it with every package its components import", (dir) => {
    const name = `@tasos/${dir}`;
    expect(imported(dir).length).toBeGreaterThan(0);
    expect(installed(name)).toEqual(expect.arrayContaining([name, ...imported(dir)]));
  });
});

describe("the README's table of parts", () => {
  it("has every part, at its level, in the frameworks it is made for", () => {
    const rows = [...readme.matchAll(/^\| \[(\w+)\]\(\S+\/([\w-]+)\/\) \| (\w+) \| (.+) \|$/gm)];
    const pascal = (part: string) => part.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
    expect(rows.map(([, name, part, level, marks]) => [name, part, `${level}s`, marks])).toEqual(
      Object.entries(levels).map(([part, level]) => {
        const rest = compiled.some((name) => name === part) ? "●" : "–";
        return [pascal(part), part, level, ["●", "●", rest, rest, rest].join(" | ")];
      }),
    );
  });
});
