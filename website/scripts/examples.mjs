// An Astro integration: writes the examples (src/examples.ts) as files before the site is built, and gives each page its
// address.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

export default function examples() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const out = join(root, "src/examples");
  return {
    name: "examples",
    hooks: {
      "astro:config:setup": async ({ command, injectRoute }) => {
        if (command === "preview") return;
        const { module } = await runnerImport(join(root, "src/examples.ts"), { root, configFile: false });
        const { files, routes } = module.made();
        // Only what changed is written, and only what is no longer an example is taken away, so a check and a server can run
        // at the same time.
        for (const [path, text] of Object.entries(files)) {
          const file = join(out, path);
          if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, text);
        }
        for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
          const file = join(entry.parentPath, entry.name);
          if (entry.isFile() && !(relative(out, file) in files)) rmSync(file, { force: true });
        }
        for (const { pattern, file } of routes) injectRoute({ pattern, entrypoint: join(out, file) });
      },
    },
  };
}
