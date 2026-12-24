// Writes the kit: node generate.mjs <settings.mjs>. The settings say where a project's tokens and examples are, how its
// dark theme is turned on, and what each part is made of; everything else is measured. It writes all of the kit or none.
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openBrowser } from "./browser.mjs";
import { FORMAT, checkKit, lookName } from "./kit-format.mjs";
import { readTokens, sameInBoth } from "./read-tokens.mjs";
import { boxOf, checkMaps, forLook, layersOf, looksOf, setWords } from "./parts.mjs";

/** @typedef {import("./kit-format.mjs").Kit} Kit */
/** @typedef {import("./kit-format.mjs").Layer} Layer */
/** @typedef {import("./kit-format.mjs").Look} Look */
/**
 * A copy to show in Examples, light and dark: a part, in a look, with words of its own.
 * @typedef {{ key: string, name: string, of: string, look?: Look, set?: Record<string, string> }} ExampleMap
 */
/**
 * @typedef {{
 *   project: string, version: string, folder: string, source: string[],
 *   tokens?: () => { variables: import("./kit-format.mjs").Variable[], skipped: import("./kit-format.mjs").Skipped[] },
 *   storybook: string, build?: string, link?: string, dark: import("./browser.mjs").Dark,
 *   ground: Kit["ground"], parts: import("./parts.mjs").PartMap[], examples?: ExampleMap[], out: string,
 * }} Settings `tokens`: only for tokens that aren't CSS variables on the page's root, which are read from there; `folder`: the repository; `source`: the folders in it that the kit describes; `storybook`: a built one's
 *   folder, or its address; `build`: the command that builds it; `link`: its public address, for each part's link
 */

/** Room round a part in its picture, so a ring drawn outside it shows. */
const ROOM = 8;

/** @param {Settings} settings @returns {Promise<{ kit: Kit, pictures: Map<string, Buffer> }>} */
export async function generate(settings) {
  const wrong = checkMaps(settings.parts);
  if (wrong.length) throw new Error(wrong.join("\n"));
  const commit = sourceCommit(settings);
  const site = await examplesAt(settings);
  /** @type {Map<string, import("./kit-format.mjs").TextStyle>} */
  const styles = new Map();
  /** @type {Map<string, Buffer>} */
  const pictures = new Map();
  /** @type {Kit["components"]} */
  const components = [];
  const browser = await openBrowser({ from: settings.folder }).catch((e) => {
    site.close();
    throw e;
  });
  /** @type {{ variables: import("./kit-format.mjs").Variable[], skipped: import("./kit-format.mjs").Skipped[] }} */
  let tokens;
  try {
    const first = settings.parts.map((map) => ({ map, look: looksOf(map)[0] }));
    tokens = settings.tokens?.() ?? (await readTokens(browser, first.map(({ map, look }) => ({ url: site.example(forLook(map.story, look)), root: forLook(map.root, look) })), settings.dark));
    const same = sameInBoth(tokens.variables, settings.dark);
    if (same) throw new Error(same);
    const { variables } = tokens;
    for (const map of settings.parts) {
      /** @type {import("./kit-format.mjs").Variant[]} */
      const variants = [];
      for (const look of looksOf(map)) {
        const root = forLook(map.root, look);
        const states = Object.values(look).flatMap((v) => map.states?.[v] ?? []);
        const page = await browser.show(site.example(forLook(map.story, look)), {
          root,
          dark: settings.dark,
          theme: /** @type {"Light" | "Dark"} */ (look.Theme),
          force: states.length ? [{ selector: root, states }] : [],
        });
        await setWords(page, root, map).catch((cause) => {
          throw new Error(`${map.name}, ${lookName(look)}: its words couldn't be set. ${cause.message.split("\n")[0]}`, { cause });
        });
        const { over, ...box } = await boxOf(page, root);
        const tree = await layersOf({ page, root, map, look, variables, styles, over });
        const picture = `pictures/${[map.key, ...Object.values(look)].join("-").toLowerCase().replace(/[^\w-]+/g, "-")}.png`;
        pictures.set(picture, await page.screenshot({ clip: { x: box.x - ROOM, y: box.y - ROOM, width: box.width + 2 * ROOM, height: box.height + 2 * ROOM }, scale: "device" }));
        variants.push({ look, size: { width: box.width, height: box.height }, texts: 0, picture, tree });
      }
      const story = forLook(map.story, looksOf(map)[0]);
      components.push({ key: map.key, name: map.name, level: map.level, about: map.about, story: settings.link ? `${settings.link}?path=/story/${story}` : story, props: map.props, variants });
    }
  } finally {
    await browser.close();
    site.close();
  }

  // How many pieces of text a part holds, its copies' too: each can be a hair wider in Figma than in a browser.
  /** @param {Layer} l @param {Layer["slots"]} [filled] what a copy of it holds in its slots @returns {number} */
  const texts = (l, filled = {}) => (l.kind === "text" ? 1 : 0) + (l.of ? texts(copied(l), l.slots) : (filled[l.prop ?? ""] ?? l.layers ?? []).reduce((n, c) => n + texts(c, filled), 0));
  const copied = (/** @type {Layer} */ l) => {
    const of = components.find((c) => c.key === l.of)?.variants[0].tree;
    if (!of) throw new Error(`${l.name} is a copy of ${l.of}, which has no part map.`);
    return of;
  };
  for (const c of components) for (const v of c.variants) v.texts = texts(v.tree);

  /** @type {Kit} */
  const kit = {
    format: FORMAT,
    project: settings.project,
    version: settings.version,
    commit,
    ground: settings.ground,
    ...tokens,
    textStyles: [...styles.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
    components,
    examples: (settings.examples ?? []).flatMap((e) =>
      /** @type {const} */ (["Light", "Dark"]).map((theme) => ({
        key: `example/${e.key}/${theme.toLowerCase()}`,
        name: e.name,
        theme,
        tree: { name: e.name, kind: /** @type {const} */ ("copy"), fields: {}, of: e.of, look: { Theme: theme, ...e.look }, ...(e.set ? { set: e.set } : {}) },
      })),
    ),
  };
  const problems = checkKit(kit, settings.project);
  if (problems.length) throw new Error(`The kit can't be drawn:\n${problems.join("\n")}`);
  return { kit, pictures };
}

/**
 * What there is to say about a kit: its size, each token that isn't a variable, and what couldn't be drawn in any of its
 * layers. What several looks share is said once.
 * @param {Kit} kit @returns {string[]}
 */
export function reportOf({ variables, skipped, components, commit }) {
  const count = (/** @type {number} */ n, /** @type {string} */ one) => `${n} ${one}${n === 1 ? "" : "s"}`;
  /** @type {Set<string>} */
  const notes = new Set();
  for (const c of components) {
    const walk = (/** @type {Layer} */ l, /** @type {string} */ where) => {
      if (l.note) notes.add(`${where}: ${l.note}`);
      for (const inner of [...(l.layers ?? []), ...Object.values(l.slots ?? {}).flat()]) walk(inner, `${c.name}, ${inner.name}`);
    };
    for (const v of c.variants) walk(v.tree, c.name);
  }
  return [
    `${count(variables.length, "variable")}, ${count(components.length, "part")} in ${count(components.reduce((n, c) => n + c.variants.length, 0), "look")}, from ${commit}.`,
    ...skipped.map((s) => `${s.css} isn't a variable: ${s.reason}`),
    ...notes,
  ];
}

/** Writes the kit and its pictures in place of the last, all at once. @param {string} out @param {{ kit: Kit, pictures: Map<string, Buffer> }} made */
export function write(out, { kit, pictures }) {
  mkdirSync(dirname(out), { recursive: true });
  const fresh = mkdtempSync(join(dirname(out), ".kit-"));
  mkdirSync(join(fresh, "pictures"));
  for (const [name, picture] of pictures) writeFileSync(join(fresh, name), picture);
  writeFileSync(join(fresh, "kit.json"), `${JSON.stringify(kit, null, 1)}\n`);
  rmSync(out, { recursive: true, force: true });
  renameSync(fresh, out);
}

/** The commit the kit describes: the last to touch its source, which must hold no change that isn't in one. @param {Settings} settings */
function sourceCommit({ folder, source }) {
  const git = (/** @type {string[]} */ ...args) => execFileSync("git", [...args, "--", ...source], { cwd: folder, encoding: "utf8" }).trim();
  const changed = git("status", "--porcelain");
  if (changed) throw new Error(`The code has changes that aren't in a commit, so the kit couldn't say which code it describes:\n${changed}`);
  return git("log", "-1", "--format=%h", "--abbrev=10");
}

/** Where the examples are: a server for a built Storybook's folder, or its address. Every story asked for is there. @param {Settings} settings */
async function examplesAt({ storybook, build = "npm run build", parts, folder, source }) {
  const remote = /^https?:/.test(storybook);
  /** @type {{ entries: Record<string, unknown> }} */
  let index;
  let base = storybook.replace(/\/?$/, "/");
  let close = () => {};
  if (remote) {
    const answer = await fetch(`${base}index.json`);
    if (!answer.ok) throw new Error(`There is no Storybook at ${base}.`);
    index = await answer.json();
  } else {
    const file = join(storybook, "index.json");
    if (!existsSync(file)) throw new Error(`The Storybook isn't built: there is no ${file}. Run: ${build}`);
    const written = Number(execFileSync("git", ["log", "-1", "--format=%ct", "--", ...source], { cwd: folder, encoding: "utf8" }));
    if (statSync(file).mtimeMs / 1000 < written) throw new Error(`The Storybook is older than the code. Run: ${build}`);
    index = JSON.parse(readFileSync(file, "utf8"));
    ({ base, close } = await serve(storybook));
  }
  const missing = parts.flatMap((p) => [...new Set(looksOf(p).map((l) => forLook(p.story, l)))].filter((s) => !index.entries[s]).map((s) => `${p.name}'s story, ${s}, isn't in the Storybook.`));
  if (missing.length) {
    close();
    throw new Error(`${missing.join("\n")}\nIf it was renamed, change its part map; if it is new, run: ${build}`);
  }
  return { example: (/** @type {string} */ story) => `${base}iframe.html?viewMode=story&id=${story}`, close };
}

const TYPES = /** @type {Record<string, string>} */ ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png" });

/** Serves a folder on this computer only, for as long as the kit takes. @param {string} folder @returns {Promise<{ base: string, close: () => void }>} */
function serve(folder) {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname));
    const file = join(folder, path);
    if (path.includes("..") || !existsSync(file) || !statSync(file).isFile()) return void response.writeHead(404).end();
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(response);
  });
  return new Promise((done) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      done({ base: `http://127.0.0.1:${port}/`, close: () => (server.closeAllConnections(), void server.close()) });
    }),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const given = process.argv[2];
  if (!given) {
    console.error("Say which settings to use: node generate.mjs settings.mjs");
    process.exit(1);
  }
  try {
    /** @type {{ default: Settings }} */
    const { default: settings } = await import(pathToFileURL(resolve(given)).href);
    const made = await generate(settings);
    write(settings.out, made);
    console.log(`${basename(settings.out)}: ${reportOf(made.kit).join("\n")}`);
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(1);
  }
}
