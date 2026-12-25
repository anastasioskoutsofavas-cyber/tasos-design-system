// Writes the kit: node generate.mjs <settings.mjs>. The settings say where a project's tokens and examples are, how its
// dark theme is turned on, and what each part is made of; everything else is measured. It writes all of the kit or none.
// With --check it makes the kit and writes nothing: to see whether it can be made, and what Figma won't show.
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, isAbsolute, join, normalize, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { openBrowser, sessionOf } from "./browser.mjs";
import { FORMAT, checkKit, lookName, coloursOf } from "./kit-format.mjs";
import { endsOf, readTokens, sameInBoth } from "./read-tokens.mjs";
import { asPartHas, besideTheirs, boxOf, checkMaps, forLook, groundOf, inWords, layersOf, looksOf, lostIn, setWords } from "./parts.mjs";
import { inHundredths } from "./ties.mjs";
import { askName, wrongFonts } from "./translate.mjs";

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

const text = (/** @type {unknown} */ v) => typeof v === "string" && v !== "";
const list = (/** @type {unknown} */ v) => Array.isArray(v) && v.length > 0;
const held = (/** @type {unknown} */ v, /** @type {string[]} */ ...names) => typeof v === "object" && v !== null && names.every((n) => text(/** @type {Record<string, unknown>} */ (v)[n]));
/** What each setting has to be, and whether it is. Those with `may` can be left out. @type {Record<string, { be: string, is: (v: unknown) => boolean, may?: true }>} */
const SETTINGS = {
  project: { be: "the project's name", is: text },
  version: { be: 'the kit\'s version, such as "0.3.0"', is: text },
  folder: { be: "the path of the repository", is: text },
  source: { be: 'a list of the folders the kit describes, such as ["src"]', is: (v) => Array.isArray(v) && list(v) && v.every(text) },
  tokens: { be: "a function that gives { variables, skipped }", is: (v) => typeof v === "function", may: true },
  storybook: { be: "a built Storybook's folder, or its address", is: text },
  build: { be: "the command that builds the Storybook", is: text, may: true },
  link: { be: "the Storybook's public address", is: text, may: true },
  dark: {
    be: 'what turns the dark theme on: { attribute: "data-mode", on: "night" }, { class: "dark" }, or "computer" when only the computer\'s own setting does',
    is: (v) => v === "computer" || held(v, "class") || held(v, "attribute", "on"),
  },
  fonts: { be: 'a font for each kind, such as { "sans-serif": "Inter" }', is: () => true, may: true },
  ground: {
    be: 'two colour tokens by their CSS names, such as { paper: "page", ink: "copy" }, and with dark: { paper: "night", ink: "snow" } in it where the dark theme takes others',
    is: (v) => held(v, "paper", "ink") && (!Object.hasOwn(/** @type {object} */ (v), "dark") || held(/** @type {{ dark: unknown }} */ (v).dark, "paper", "ink")),
  },
  parts: { be: "a list with a map for each part", is: list },
  examples: { be: "a list of copies to show", is: Array.isArray, may: true },
  out: { be: "the path of a folder of the kit's own", is: text },
};

/** What is wrong with the settings: none when they can be used. @param {Settings} settings @returns {string[]} */
function wrongSettings(settings) {
  if (typeof settings !== "object" || !settings) return ["The settings file exports nothing by default. Write: export default { … }"];
  const given = /** @type {Record<string, unknown>} */ (settings);
  const missing = Object.keys(SETTINGS).filter((n) => !SETTINGS[n].may && given[n] === undefined);
  return [
    ...(missing.length ? [`The settings have no ${inWords(missing, "or")}.`] : []),
    ...Object.keys(given).filter((n) => !SETTINGS[n]).map((n) => `"${n}" isn't one of the settings: they are ${inWords(Object.keys(SETTINGS), "and")}.`),
    ...Object.entries(SETTINGS).filter(([n, { is }]) => given[n] !== undefined && !is(given[n])).map(([n, { be }]) => `"${n}" in the settings has to be ${be}.`),
    ...(list(given.parts) ? checkMaps(settings.parts) : []),
    ...wrongFonts(settings.fonts),
  ];
}

/** Whether a part takes another colour token in the dark than in the light. @param {Kit["components"][number]} c */
function differs(c) {
  /** @param {Layer} l @returns {(string | undefined)[]} */
  const ties = (l) => [...coloursOf(l).map((v) => v.tie?.replace(/^Colour \w+\//, "")), ...(l.layers ?? []).flatMap(ties)];
  const [light, dark] = ["Light", "Dark"].map((theme) => c.variants.filter((v) => v.look.Theme === theme).flatMap((v) => ties(v.tree)));
  return dark.some((tie, i) => tie && light[i] && tie !== light[i]);
}

/** Problems with the parts, said together. One that stops several is said of the first, with the others' names. @param {{ part: string, says: string, why: string }[]} found */
function together(found) {
  /** @type {Map<string, { says: string, others: string[] }>} */
  const once = new Map();
  for (const { part, says, why } of found) {
    const known = once.get(why);
    if (known) known.others.push(part);
    else once.set(why, { says, others: [] });
  }
  return [...once.values()].map(({ says, others }) => (others.length ? `${says}\nThe same stops ${inWords(others, "and")}.` : says)).join("\n");
}

/**
 * Makes the kit. What stops it is said all at once, as far as it can be told: each part's first problem.
 * @param {Settings} settings
 * @param {{ check?: boolean }} [how] `check`: to see whether it can be made, so what it only waits for doesn't stop it
 * @returns {Promise<{ kit: Kit, pictures: Map<string, Buffer>, waits: string[] }>} `waits`: what has to be done before the kit can be made: a commit, a font
 */
export async function generate(settings, { check = false } = {}) {
  const wrong = wrongSettings(settings);
  if (wrong.length) throw new Error(wrong.join("\n"));
  const { commit, files, waits, problems } = sourceOf(settings);
  if (!check) problems.push(...waits);
  try {
    roomFor(settings.out);
  } catch (e) {
    problems.unshift(/** @type {Error} */ (e).message);
  }
  const site = await examplesAt(settings, files).catch((e) => void problems.push(e.message));
  if (!site || problems.length) {
    site?.close();
    throw new Error(problems.join("\n"));
  }
  /** @type {Map<string, import("./kit-format.mjs").TextStyle>} */
  const styles = new Map();
  /** @type {Map<string, Buffer>} */
  const pictures = new Map();
  /** @type {Kit["components"]} */
  const components = [];
  /** @type {import("./parts.mjs").Copy[]} */
  const copies = [];
  const browser = await openBrowser({ from: settings.folder, fonts: settings.fonts }).catch((e) => {
    site.close();
    throw e;
  });
  /** @type {{ variables: import("./kit-format.mjs").Variable[], skipped: import("./kit-format.mjs").Skipped[] }} */
  let tokens;
  try {
    const first = settings.parts.map((map) => ({ map, look: looksOf(map)[0] }));
    /** The examples that show nothing: each part says so itself, by its name. @type {Error[]} */
    const lost = [];
    const own = await settings.tokens?.();
    if (own && ![own.variables, own.skipped].every(Array.isArray)) throw new Error('"tokens" in the settings has to give { variables, skipped }, each a list.');
    tokens = own ?? (await readTokens(browser, first.map(({ map, look }) => ({ url: site.example(forLook(map.story, look)), root: forLook(map.root, look) })), settings.dark, lost));
    const { variables } = tokens;
    const ground = [settings.ground.paper, settings.ground.ink].flatMap((name) => variables.find((v) => v.key === `Colour light/${name}`)?.css ?? []);
    /** @type {{ part: string, says: string, why: string }[]} */
    const found = [];
    /** The fonts a person chose that this computer doesn't have. @type {Set<string>} */
    const lacking = new Set();
    const lacks = (/** @type {string} */ font) => Object.values(settings.fonts ?? {}).includes(font) && Boolean(lacking.add(font));
    /** The parts a theme on the page's root doesn't reach, and what stands between. @type {{ name: string, by: string }[]} */
    const unreached = [];
    for (const map of settings.parts) {
      /** @type {import("./kit-format.mjs").Variant[]} */
      const variants = [];
      /** @type {Record<string, Awaited<ReturnType<typeof groundOf>>>} */
      const stands = {};
      const story = forLook(map.story, looksOf(map)[0]);
      components.push({ key: map.key, name: map.name, level: map.level, about: map.about, story: settings.link ? `${settings.link}?path=/story/${story}` : story, props: map.props, variants });
      for (const look of looksOf(map)) {
        const root = forLook(map.root, look);
        const states = Object.values(look).flatMap((v) => map.states?.[v] ?? []);
        try {
          const page = await browser.show(site.example(forLook(map.story, look)), {
            root,
            dark: settings.dark,
            theme: /** @type {"Light" | "Dark"} */ (look.Theme),
            force: states.length ? [{ selector: root, states }] : [],
          });
          stands[look.Theme] ??= await groundOf(page, ground);
          const missing = await lostIn(page, root, map.tree);
          if (missing.length) throw new Error(`${missing.join(" ")} Check "at" in its map.`);
          await setWords(page, root, map);
          const box = await boxOf(page, root);
          const tree = await layersOf({ page, map, look, variables, styles, parts: settings.parts, lacks, copies });
          const called = [map.key, ...Object.values(look)].join("-").toLowerCase().replace(/[^\w-]+/g, "-");
          // Two looks named in letters a file's name leaves out would share one.
          let picture = `pictures/${called}.png`;
          for (let n = 2; pictures.has(picture); n++) picture = `pictures/${called}-${n}.png`;
          pictures.set(picture, await pictureOf(page, box));
          variants.push({ look, size: { width: box.width, height: box.height }, texts: 0, picture, tree });
        } catch (e) {
          const { message, cause } = /** @type {Error} */ (e);
          found.push({ part: map.name, says: `${map.name}, ${lookName(look)}: ${message}`, why: cause instanceof Error ? cause.message : message });
          break;
        }
      }
      const { Light: light, Dark: night } = stands;
      if (light && night?.by && light.root !== night.root && light.here === night.here) unreached.push({ name: map.name, by: night.by });
    }
    // Some parts may stand on a box that is dark on purpose; when no part is reached, the theme is put in the wrong place.
    if (unreached.length && unreached.length === settings.parts.length) {
      const says = `The dark theme on the page's root reaches no part: ${unreached[0].by} for what is in it. Have your Storybook put the theme on the page's root.`;
      found.unshift({ part: "", says, why: says });
    }
    // The tokens may be the same in both and the parts still differ, each taking another in the dark, as with Tailwind's "dark:".
    const same = variables.length || !lost.length ? sameInBoth(variables, settings.dark, tokens.skipped) : undefined;
    if (same && !components.some(differs)) found.unshift({ part: "", says: same, why: same });
    else if (!settings.ground.dark) {
      const { paper, ink } = settings.ground;
      const [day, night] = ["light", "dark"].map((theme) => endsOf(variables)(`Colour ${theme}/${paper}`));
      const says = `${paper} is the same colour in both themes, so the dark looks would stand on the light ones' paper. Name the dark theme's own in the settings, or the same two again if it has none: ground: { paper: "${paper}", ink: "${ink}", dark: { paper: "…", ink: "…" } }.`;
      if (day && day === night) found.push({ part: "", says, why: says });
    }
    // Figma knows a font by its maker's name, not by one a package made up for it.
    const asked = new Set([...styles.values()].map((s) => askName(String(s.fields.fontFamily.value), settings.fonts)));
    for (const says of asked) if (says) found.push({ part: "", says, why: says });
    const install = [...lacking].map((font) => `${font}, the font chosen for Figma, isn't on this computer. Install it and run this again, or choose another in "fonts": without it, every size would be another font's.`);
    if (check) waits.push(...install);
    else found.push(...install.map((why) => ({ part: "", says: why, why })));
    if (found.length) throw new Error(together(found));
    if (lost.length) throw lost[0];
    besideTheirs(copies, components);
  } finally {
    await browser.close();
    site.close();
  }

  const called = (/** @type {unknown} */ name) => /** @type {Record<string, string>} */ (settings.fonts ?? {})[String(name)] ?? name;
  for (const s of styles.values()) s.fields.fontFamily.value = /** @type {string} */ (called(s.fields.fontFamily.value));
  for (const v of tokens.variables) if (v.type === "STRING" && typeof v.value === "string") v.value = /** @type {string} */ (called(v.value));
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
        tree: { name: e.name, kind: /** @type {const} */ ("copy"), fields: {}, of: e.of, look: asPartHas({ Theme: theme, ...e.look }, settings.parts.find((p) => p.key === e.of)), ...(e.set ? { set: e.set } : {}) },
      })),
    ),
  };
  inHundredths(kit);
  const cannot = checkKit(kit, settings.project);
  if (cannot.length) throw new Error(`The kit can't be drawn:\n${cannot.join("\n")}`);

  // How many pieces of text a part holds, its copies' too: each can be a hair wider in Figma than in a browser.
  /** @param {Layer} l @param {Layer["slots"]} [filled] what a copy of it holds in its slots @returns {number} */
  const texts = (l, filled = {}) => (l.kind === "text" ? 1 : 0) + (l.of ? texts(copied(l), l.slots) : (filled[l.prop ?? ""] ?? l.layers ?? []).reduce((n, c) => n + texts(c, filled), 0));
  const copied = (/** @type {Layer} */ l) => /** @type {Kit["components"][number]} */ (components.find((c) => c.key === l.of)).variants[0].tree;
  for (const c of components) for (const v of c.variants) v.texts = texts(v.tree);
  return { kit, pictures, waits };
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
  /** Looks of one theme that are the same in every value: either is as likely to be one that was never set up. @type {string[]} */
  const same = [];
  for (const c of components) {
    /** @type {Map<string, string[]>} */
    const drawn = new Map();
    for (const v of c.variants) {
      const all = JSON.stringify([v.look.Theme, v.size, v.tree]);
      drawn.set(all, [...(drawn.get(all) ?? []), lookName(v.look)]);
    }
    for (const looks of drawn.values()) if (looks.length > 1) same.push(`${c.name}: ${looks.join(" and ")} came out the same. If they shouldn't, look at the part's "states" and "story".`);
  }
  return [
    `${count(variables.length, "variable")}, ${count(components.length, "part")} in ${count(components.reduce((n, c) => n + c.variants.length, 0), "look")}${commit ? `, from ${commit}` : ""}.`,
    ...(chosenFonts.length ? [`Drawn in ${chosenFonts.join(" and ")}, chosen in place of fonts that come with a computer.`] : []),
    ...skipped.map((s) => `${s.css ?? s.from} isn't a variable: ${s.reason}`),
    ...notes,
    ...same,
  ];
}

/**
 * A part's picture, with room round it. What stands against the page's edge, or beyond the window, is brought in first:
 * a browser takes no picture of what is over the edge.
 * @param {import("playwright").Page} page @param {{ x: number, y: number, width: number, height: number }} box @returns {Promise<Buffer>}
 */
export const pictureOf = (page, box) => taken(page, box).catch((e) => {
  throw new Error(`The browser took no picture of it: ${stripVTControlCharacters(e.message).split("\n")[0]}`, { cause: e });
});
/** @param {import("playwright").Page} page @param {{ x: number, y: number, width: number, height: number }} box @returns {Promise<Buffer>} */
async function taken(page, box) {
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
  let there = resolve(out);
  while (!existsSync(there)) there = dirname(there);
  try {
    accessSync(there, constants.W_OK);
  } catch {
    throw new Error(`The kit can't be written in ${out}: ${there} takes no files from you. Name another folder as "out" in the settings. Nothing was written.`);
  }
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

/**
 * The commit the kit describes, the last to touch its source, and the files it is made of: those git keeps or would keep, so
 * none that a build writes. `waits` is what has to be done before there is such a commit; `problems` are the settings'.
 * @param {Settings} settings @returns {{ commit: string, files: string[], waits: string[], problems: string[] }}
 */
function sourceOf({ folder, source, out }) {
  if (!existsSync(folder)) return { commit: "", files: [], waits: [], problems: [`"folder" in the settings is ${folder}, and there is no such folder.`] };
  const git = (/** @type {string[]} */ ...args) => execFileSync("git", args, { cwd: folder, encoding: "utf8", stdio: "pipe", maxBuffer: Infinity });
  const there = source.filter((name) => existsSync(resolve(folder, name)));
  // The kit itself is no code, where a source takes its folder in. Beside such a path git finds nothing in "src/".
  const kit = relative(folder, resolve(out));
  const but = kit && !kit.startsWith("..") && !isAbsolute(kit) ? [`:(exclude)${kit}`] : [];
  const problems = source.filter((name) => !there.includes(name)).map((name) => `"source" in the settings names ${name}, and there is nothing by that name in ${folder}.`);
  try {
    const files = there.flatMap((name) => {
      const kept = git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", name.replace(/(?<=.)\/+$/, ""), ...but).split("\0").filter(Boolean);
      if (!kept.length) problems.push(`"source" in the settings names ${name}, and git keeps nothing in it, so no commit would hold it. Name the folder the code is written in.`);
      return kept;
    });
    const changed = there.length ? git("--no-optional-locks", "status", "--porcelain", "--", ...there, ...but).trimEnd() : "";
    if (changed) return { commit: "", files, problems, waits: [`The code has changes that aren't in a commit, so the kit couldn't say which code it describes:\n${changed}`] };
    return { commit: there.length ? git("log", "-1", "--format=%h", "--abbrev=10", "--", ...there, ...but).trim() : "", files, waits: [], problems };
  } catch (e) {
    const { stderr, message } = /** @type {Error & { stderr?: string }} */ (e);
    const says = (stderr || message).trim().split("\n").at(-1)?.replace(/^fatal: /, "");
    return { commit: "", files: [], problems, waits: [`The kit names the commit it describes, and git can't say which that is: ${says}`] };
  }
}

/**
 * Where the examples are: a server for a built Storybook's folder, or its address. Every story asked for is there.
 * @param {Settings} settings @param {string[]} files the code they show
 */
async function examplesAt({ storybook, build = "npm run build", parts, folder }, files) {
  const remote = /^https?:/.test(storybook);
  if (/^[\w.-]+:\d+(\/|$)/.test(storybook)) throw new Error(`"storybook" in the settings is ${storybook}. If that is its address, write http://${storybook}`);
  /** @type {{ entries: Record<string, unknown> }} */
  let index;
  let base = storybook.replace(/\/?$/, "/");
  let close = () => {};
  if (remote) {
    const answer = await fetch(`${base}index.json`).catch((cause) => {
      const why = cause.cause?.message?.trim();
      throw new Error(`No Storybook is running at ${base}${why ? `, or it can't be reached (${why})` : ""}. Start it, then make the kit again.`, { cause });
    });
    if (answer.status >= 500) throw new Error(`The Storybook at ${base} can't list its stories: ${(await answer.text()).trim().slice(0, 500)}`);
    index = await answer.json().catch(() => ({}));
    if (!answer.ok || !index.entries) throw new Error(`What answers at ${base} isn't a Storybook: it has no index.json with stories in it. Check "storybook" in the settings.`);
  } else {
    const file = join(storybook, "index.json");
    if (!existsSync(file)) throw new Error(`The Storybook isn't built: there is no ${file}. Run: ${build}`);
    const built = statSync(file).mtimeMs;
    const since = files.find((f) => (statSync(join(folder, f), { throwIfNoEntry: false })?.mtimeMs ?? 0) > built);
    if (since) throw new Error(`The Storybook is older than the code: ${since} changed after it was built. Run: ${build}`);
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

/** A browser runs no script, and shows no svg, that is sent as anything else. @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
};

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

// Its folder may be a link to where an installer keeps it, and then only one of the two is the file's own address.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const given = process.argv.slice(2);
  const check = given.includes("--check");
  const [file, other] = given.filter((a) => a !== "--check");
  const strange = file?.startsWith("-") ? file : other;
  try {
    if (!file || strange) throw new Error(`${strange ? `"${strange}" means nothing here. ` : ""}Say which settings to use: node generate.mjs settings.mjs. Add --check to see whether the kit can be made, and write nothing.`);
    /** @type {{ default: Settings }} */
    const { default: settings } = await import(pathToFileURL(resolve(file)).href).catch((e) => {
      // Which line goes wrong is in the stack, above Node's own; of code it can't read, Node says so only when it runs the file.
      const says = (e instanceof SyntaxError && spawnSync(process.execPath, [resolve(file)], { encoding: "utf8" }).stderr) || String(e.stack);
      const lines = says.split("\n");
      const own = lines.findIndex((l) => /^\s+at .*\bnode:/.test(l));
      throw new Error(`${file} can't be read.\n${lines.slice(0, own < 0 ? undefined : own).join("\n").trim()}`);
    });
    const { waits, ...made } = await generate(settings, { check });
    const [size, ...rest] = reportOf(made.kit);
    if (check) console.log([`Checked, and nothing was written. ${waits.length ? "" : "The kit can be made: "}${size}`, ...waits, ...rest].join("\n"));
    else {
      write(settings.out, made);
      console.log(`${basename(settings.out)}: ${[size, ...rest].join("\n")}`);
    }
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(1);
  }
}
