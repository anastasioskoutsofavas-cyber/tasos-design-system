// Draws a kit in the file that is open, or says what drawing it would do. Both are one walk over the kit: the plan is
// the walk without writing, so what a person says yes to is what is done.
import { checkKit, lookName, type Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, keyOf, mark, note, rowKey } from "./keys.ts";
import { drawExamples, drawFoundations, drawParts, drawSections, fitSections, readPage, stampOf } from "./sections.ts";
import { gone, learn, type Change, type Walk } from "./settle.ts";
import { drawStyles, loadFonts, loadWritten, readStyles } from "./styles.ts";
import { drawVariables, readVariables } from "./variables.ts";

export interface Options {
  /** The day, as the stamp writes it. */
  today?: string;
  tell?: (text: string) => void;
}

/** What drawing the kit would make or change, in the order it would be done. */
export const plan = async (kit: Kit): Promise<Change[]> => (await walkOver(kit, false)).changes;

/**
 * Draws the kit, and gives back what was made or changed: what the plan says at that moment. Drawing one thing can move
 * another on the way, which is put right as it comes and is nobody's doing.
 */
export async function draw(kit: Kit, options: Options = {}): Promise<Change[]> {
  const changes = await plan(kit);
  await walkOver(kit, true, options);
  return changes;
}

export async function walkOver(kit: Kit, write: boolean, { today = "", tell = () => {} }: Options = {}): Promise<Walk> {
  const page = (figma.root.children.find((p) => keyOf(p) === "page") as PageNode | undefined) ?? null;
  const problems = checkKit(kit, page ? note(page, "project") : undefined);
  if (problems.length) throw new Error(`This kit can't be drawn. ${problems.join(" ")}`);
  if (!page && !(await isEmpty())) throw new Error("This file has other work in it. Open a new, empty design file and draw there. Nothing was drawn.");
  const { font, styles } = await loadFonts(kit);
  const walk: Walk = { kit, write, tell, font, page, changes: [], tied: 0, plain: [], unexplained: [], variables: new Map(), styles: new Map(), keys: new Map(), tops: new Map(), made: new Set(), away: new Set(), underlined: new Set(), looks: new Set(kit.components.flatMap((c) => c.variants.map((v) => `${c.key}/${lookName(v.look)}`))) };

  if (page) await figma.setCurrentPageAsync(page);
  else if (write) {
    // First of all, so that a file drawn halfway is known as this project's.
    walk.page = figma.currentPage;
    mark(walk.page, "page");
    keep(walk.page, "project", kit.project);
    walk.page.name = "Design system";
  }
  await readVariables(walk);
  await readStyles(walk);
  await readPage(walk);
  readable(walk);
  await loadWritten(walk, styles);

  tell("Drawing the variables");
  await drawVariables(walk);
  await drawStyles(walk);
  await drawSections(walk);
  tell("Drawing the foundations");
  await drawFoundations(walk, today);
  await drawParts(walk);
  tell("Drawing the examples");
  await drawExamples(walk);
  sayGone(walk);
  walk.changes = brief(walk);
  if (write && walk.changes.some((c) => c.what !== "gone")) {
    fitSections(walk);
    const stamp = walk.tops.get("stamp") as TextNode;
    const words = stampOf(kit, today);
    if (stamp.characters !== words) {
      stamp.characters = words;
      learn(stamp, "characters", words);
    }
  }
  return walk;
}

/** The properties a look's name gives, in any order. None when it isn't a look's name. */
function givenBy(name: string) {
  const parts = name.split(", ").map((p) => p.split("="));
  return parts.every((p) => p.length > 1) ? parts.map(([property]) => property).sort().join() : null;
}

/** Figma gives nothing about a part whose looks don't all give the same properties, or with two of one name, which a look made twice by hand can leave. */
function readable(walk: Walk) {
  for (const c of walk.kit.components) {
    const looks = (walk.tops.get(c.key) as ComponentSetNode | undefined)?.children ?? [];
    const given = new Set(looks.map((v) => givenBy(v.name)));
    const odd = given.size > 1 || given.has(null) ? looks.find((v) => givenBy(v.name) !== givenBy(lookName(c.variants[0].look))) : undefined;
    if (odd) {
      const was = keyOf(odd).slice(c.key.length + 1);
      throw new Error(`${c.name} has a look named ${odd.name}, and Figma can't read such a part. Call it ${was ? `${was}, as it was` : `something like ${lookName(c.variants[0].look)}`}, and choose the kit again. Nothing was drawn.`);
    }
    const names = looks.map((v) => v.name);
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) throw new Error(`${c.name} has two looks with the same name, ${twice}, and Figma can't read such a part. Take one out, or give it another name, and choose the kit again. Nothing was drawn.`);
  }
}

/** The parts, looks and examples on the page that the kit no longer has. */
function sayGone(walk: Walk) {
  const { components, examples } = walk.kit;
  for (const [key, n] of walk.tops) {
    if (key.startsWith("example/") && !examples.some((e) => e.key === key)) gone(walk, key, `The example ${n.name}`);
    if (n.type !== "COMPONENT_SET") continue;
    const c = components.find((p) => p.key === key);
    if (!c) gone(walk, key, n.name);
    else for (const v of n.children) {
      const look = keyOf(v).slice(key.length + 1);
      if (n.children.find((o) => keyOf(o) === keyOf(v)) !== v) walk.unexplained.push({ layer: `${c.name}, ${v.name}`, field: "layer", value: "there", reason: "the code doesn't have it" });
      if (look && !c.variants.some((k) => lookName(k.look) === look)) gone(walk, keyOf(v), `${c.name}, ${look}`);
    }
  }
}

/** One line for each token and text style: what is written about it, there and in the Foundations, goes with its value. */
function brief(walk: Walk): Change[] {
  const rows = new Map([...walk.kit.variables, ...walk.kit.textStyles].map((t) => [t.key, rowKey(t.key)]));
  const said = new Set<string>();
  const shown = new Set<string>();
  const kept = walk.changes.filter((c) => {
    const row = c.what === "make" ? undefined : rows.get(c.key);
    if (row === undefined) return true;
    shown.add(row);
    // A style's size and its line are two things to say; a token has only its value.
    if (c.key.startsWith("style/")) return true;
    return !said.has(c.key) && said.add(c.key);
  });
  // A row's key has three parts, and what the row holds has its row's key first.
  return kept.filter((c) => c.what !== "change" || !shown.has(c.key.split("/", 3).join("/")));
}

/** Whether the file holds nothing yet: no layers on any page, no variables, no text styles. */
async function isEmpty() {
  for (const p of figma.root.children) {
    await p.loadAsync();
    if (p.children.length) return false;
  }
  return !(await figma.variables.getLocalVariableCollectionsAsync()).length && !(await figma.getLocalTextStylesAsync()).length;
}
