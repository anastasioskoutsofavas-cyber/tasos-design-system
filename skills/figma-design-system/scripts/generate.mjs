// Writes the kit: node generate.mjs <settings.mjs>. The settings say where a project's tokens and examples are, how its
// dark theme is turned on, and what each part is made of; everything else is measured. It writes all of the kit or none.
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openBrowser, sessionOf } from "./browser.mjs";
import { FORMAT, checkKit, lookName } from "./kit-format.mjs";
import { readTokens, sameInBoth } from "./read-tokens.mjs";
import { boxOf, checkMaps, forLook, layersOf, looksOf, setWords } from "./parts.mjs";
import { wrongFonts } from "./translate.mjs";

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
 *   storybook: string, build?: string, link?: string, dark: import("./browser.mjs").Dark, fonts?: import("./translate.mjs").Fonts,
 *   ground: Kit["ground"], parts: import("./parts.mjs").PartMap[], examples?: ExampleMap[], out: string,
 * }} Settings `tokens`: only for tokens that aren't CSS variables on the page's root, which are read from there; `folder`: the repository; `source`: the folders in it that the kit describes; `storybook`: a built one's
 *   folder, or its address; `build`: the command that builds it; `link`: its public address, for each part's link; `fonts`: the ones
 *   a person chose, where the code's own come with a computer
 */

/** Room round a part in its picture, so a ring drawn outside it shows. */
const ROOM = 8;

/** @param {Settings} settings @returns {Promise<{ kit: Kit, pictures: Map<string, Buffer> }>} */
export async function generate(settings) {
  const wrong = [...checkMaps(settings.parts), ...wrongFonts(settings.fonts)];
  if (wrong.length) throw new Error(wrong.join("\n"));
  roomFor(settings.out);
  const commit = sourceCommit(settings);
  const site = await examplesAt(settings);
  /** @type {Map<string, import("./kit-format.mjs").TextStyle>} */
  const styles = new Map();
  /** @type {Map<string, Buffer>} */
  const pictures = new Map();
  /** @type {Kit["components"]} */
  const components = [];
  const browser = await openBrowser({ from: settings.folder, fonts: settings.fonts }).catch((e) => {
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
        const box = await boxOf(page, root);
        const tree = await layersOf({ page, root, map, look, variables, styles, parts: settings.parts });
        const called = [map.key, ...Object.values(look)].join("-").toLowerCase().replace(/[^\w-]+/g, "-");
        // Two looks named in letters a file's name leaves out would share one.
        let picture = `pictures/${called}.png`;
        for (let n = 2; pictures.has(picture); n++) picture = `pictures/${called}-${n}.png`;
        pictures.set(picture, await pictureOf(page, box));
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

  const used = new Set([...styles.values()].map((s) => s.fields.fontFamily.value).concat(tokens.variables.map((v) => (v.type === "STRING" ? String(v.value) : ""))));
  /** @type {Kit} */
  const kit = {
    format: FORMAT,
    project: settings.project,
    version: settings.version,
    commit,
    ground: settings.ground,
    chosenFonts: [...new Set(Object.values(settings.fonts ?? {}))].filter((f) => used.has(f)),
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
 * What there is to say about a kit: its size, the fonts a person chose, each token that isn't a variable, and what couldn't be drawn in any of its
 * layers. What several looks share is said once.
 * @param {Kit} kit @returns {string[]}
 */
export function reportOf({ variables, skipped, components, commit, chosenFonts }) {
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
    ...(chosenFonts.length ? [`Drawn in ${chosenFonts.join(" and ")}, chosen in place of fonts that come with a computer.`] : []),
    ...skipped.map((s) => `${s.css} isn't a variable: ${s.reason}`),
    ...notes,
  ];
}

/**
 * A part's picture, with room round it. What stands against the page's edge, or beyond the window, is brought in first:
 * a browser takes no picture of what is over the edge.
 * @param {import("playwright").Page} page @param {{ x: number, y: number, width: number, height: number }} box @returns {Promise<Buffer>}
 */
export async function pictureOf(page, box) {
  const clip = { x: box.x - ROOM, y: box.y - ROOM, width: box.width + 2 * ROOM, height: box.height + 2 * ROOM };
  const seen = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  if (clip.x >= 0 && clip.y >= 0 && clip.x + clip.width <= seen.width && clip.y + clip.height <= seen.height) return page.screenshot({ clip, scale: "device" });
  const by = { x: Math.max(0, -clip.x), y: Math.max(0, -clip.y) };
  await page.evaluate(({ by, right, bottom }) => {
    document.documentElement.style.setProperty("transform", `translate(${by.x}px, ${by.y}px)`, "important");
    // A page ends where its boxes do, not where a ring round the last one does: a speck past it makes room.
    const speck = document.createElement("i");
    speck.id = "picture-room";
    speck.style.cssText = `all:initial;position:absolute;left:${right}px;top:${bottom}px;width:1px;height:1px`;
    document.documentElement.append(speck);
  }, { by, right: clip.x + clip.width, bottom: clip.y + clip.height });
  try {
    const { data } = await sessionOf(page).send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...clip, x: clip.x + by.x, y: clip.y + by.y, scale: 1 } });
    return Buffer.from(data, "base64");
  } finally {
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("transform");
      document.getElementById("picture-room")?.remove();
    });
  }
}

/** The pictures a kit in this folder names, or nothing when what is there isn't a kit. @param {string} out @returns {string[] | undefined} */
function lastKit(out) {
  try {
    /** @type {Kit} */
    const old = JSON.parse(readFileSync(join(out, "kit.json"), "utf8"));
    if (typeof old.format !== "number") return;
    return old.components.flatMap((c) => c.variants.map((v) => v.picture)).filter((p) => /^pictures\/[^/\\]+\.png$/.test(p));
  } catch {
    // No kit.json, or not one of these.
  }
}

/** Stops when a folder holds other work: only one that is empty, or has a kit in it, takes the next. @param {string} out */
export function roomFor(out) {
  if (!existsSync(out) || lastKit(out)) return;
  const others = readdirSync(out).filter((f) => !/^(\.DS_Store|Thumbs\.db|desktop\.ini)$/.test(f));
  if (others.length) throw new Error(`${out} holds other files (${others.slice(0, 3).join(", ")}${others.length > 3 ? " and more" : ""}). Name a folder of the kit's own as "out" in the settings. Nothing was written.`);
}

/** Writes the kit and its pictures in place of the last. Only what the last kit named is taken away. @param {string} out @param {{ kit: Kit, pictures: Map<string, Buffer> }} made */
export function write(out, { kit, pictures }) {
  roomFor(out);
  const old = lastKit(out) ?? [];
  mkdirSync(join(out, "pictures"), { recursive: true });
  // Beside its place first, so that a kit cut short leaves the last one whole.
  const fresh = mkdtempSync(join(dirname(out), ".kit-"));
  try {
    mkdirSync(join(fresh, "pictures"));
    for (const [name, picture] of pictures) writeFileSync(join(fresh, name), picture);
    writeFileSync(join(fresh, "kit.json"), `${JSON.stringify(kit, null, 1)}\n`);
    for (const name of [...pictures.keys(), "kit.json"]) renameSync(join(fresh, name), join(out, name));
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
  for (const name of old) if (!pictures.has(name)) rmSync(join(out, name), { force: true });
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
    const answer = await fetch(`${base}index.json`).catch((cause) => {
      throw new Error(`No Storybook is running at ${base}. Start it, then make the kit again.`, { cause });
    });
    index = await answer.json().catch(() => ({}));
    if (!answer.ok || !index.entries) throw new Error(`What answers at ${base} isn't a Storybook: it has no index.json with stories in it. Check "storybook" in the settings.`);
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
    throw new Error(`${missing.join("\n")}\nIf it was renamed, change its part map; if it is new, ${remote ? `check that the Storybook at ${base} is running from the code you have now` : `run: ${build}`}`);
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
