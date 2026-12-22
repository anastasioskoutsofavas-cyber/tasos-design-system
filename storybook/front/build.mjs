// Builds the front door beside the five Storybooks it opens. They live inside its folder, and Storybook empties the
// folder it builds into: it is built apart, then its files are put there.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const apart = mkdtempSync(join(tmpdir(), "front-door-"));
try {
  execFileSync("storybook", ["build", "--quiet", "--disable-telemetry", "-o", apart], { stdio: "inherit" });
  cpSync(apart, fileURLToPath(new URL("../../website/public/storybook/", import.meta.url)), { recursive: true });
} finally {
  rmSync(apart, { recursive: true, force: true });
}
