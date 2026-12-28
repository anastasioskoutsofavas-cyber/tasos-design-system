// The tools that draw this design system in Figma, and bring home what is changed there, are Nostos':
// https://github.com/anastasioskoutsofavas-cyber/nostos. This fetches its skill from one release, by the fingerprint
// written here, to where an agent looks for skills. Git ignores that folder. Run: npm run figma:tools
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL = ".claude/skills/figma-design-system";
/** What says that the folder is this script's own, and which file it came from. */
const MARK = ".fetched";

/** To take a newer release, change both: GitHub shows a file's SHA-256 beside it. */
const VERSION = "0.1.1";
const TOOLS = {
  root: fileURLToPath(new URL("..", import.meta.url)),
  from: `https://github.com/anastasioskoutsofavas-cyber/nostos/releases/download/v${VERSION}/figma-design-system.zip`,
  sha256: "5c1178b2ad198a3a363e5204d9215a5b30e33e8c82afac2bdee919d6d6ee73b0",
};

/** Puts the skill in its folder, if this very file isn't there yet. Says whether it fetched it. */
export async function getTools({ root, from, sha256 } = TOOLS) {
  const skill = join(root, SKILL);
  const mark = join(skill, MARK);
  if (existsSync(mark) && readFileSync(mark, "utf8") === sha256) return false;
  if (existsSync(skill) && !existsSync(mark)) throw new Error(`${SKILL} is there already, and isn't from here: move it away, then run this again.`);

  const answer = await fetch(from).catch((e) => {
    throw new Error(`${from} doesn't answer: ${e.cause?.message ?? e.message}`);
  });
  if (!answer.ok) throw new Error(`${from} answers ${answer.status}.`);
  const zip = Buffer.from(await answer.arrayBuffer());
  const print = createHash("sha256").update(zip).digest("hex");
  if (print !== sha256) throw new Error(`${from} has the fingerprint ${print}, not ${sha256}: nothing of it is used.`);

  // Unpacked beside its place, on the same disk, so that it moves there whole.
  mkdirSync(join(root, ".claude"), { recursive: true });
  const beside = mkdtempSync(join(root, ".claude", "fetching-"));
  try {
    writeFileSync(join(beside, "skill.zip"), zip);
    execFileSync("unzip", ["-q", "skill.zip"], { cwd: beside });
    writeFileSync(join(beside, basename(SKILL), MARK), sha256);
    mkdirSync(dirname(skill), { recursive: true });
    rmSync(skill, { recursive: true, force: true });
    renameSync(join(beside, basename(SKILL)), skill);
  } finally {
    rmSync(beside, { recursive: true, force: true });
  }
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fetched = await getTools().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
  if (fetched) console.log(`Nostos ${VERSION} is in ${SKILL}`);
}
