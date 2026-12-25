// Draws a kit in the file that is open, or says what drawing it would do. Both are one walk over the kit: the plan is
// the walk without writing, so what a person says yes to is what is done.
import { checkKit, lookName, type Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, keyOf, mark, note, noted, own, rowKey } from "./keys.ts";
import { layOut } from "./layout.ts";
import { readable, renameLooks, withKey } from "./looks.ts";
import { anyPropertyOf } from "./properties.ts";
import { drawExamples, drawFoundations, drawParts, drawSections, readPage, stampOf } from "./sections.ts";
import { forgetUnasked, gone, learn, type Change, type Walk } from "./settle.ts";
import { drawStyles, loadFonts, loadWritten, readStyles } from "./styles.ts";
import { drawVariables, readVariables } from "./variables.ts";

export interface Options {
  /** The day, as the stamp writes it. */
  today?: string;
  tell?: (text: string) => void;
  /** Asked with what would be done, just before it is. When it says no, nothing is drawn. */
  agreed?: (changes: Change[]) => boolean;
}

/** What drawing the kit would make or change, in the order it would be done. */
export const plan = async (kit: Kit): Promise<Change[]> => (await walkOver(kit, false)).changes;

/**
 * Draws the kit, and gives back what was made or changed: what the plan says at that moment. Drawing one thing can move
 * another on the way, which is put right as it comes and is nobody's doing.
 */
export async function draw(kit: Kit, { agreed = () => true, ...options }: Options = {}): Promise<Change[]> {
  const changes = await plan(kit);
  if (agreed(changes)) await walkOver(kit, true, options);
  return changes;
}

export async function walkOver(kit: Kit, write: boolean, { today = "", tell = () => {} }: Options = {}): Promise<Walk> {
  const page = await pageDrawnOn();
  // A file whose page someone deleted still has the variables, and they say whose they are.
  const ours = (await figma.variables.getLocalVariableCollectionsAsync()).filter((c) => keyOf(c));
  const problems = checkKit(kit, [...(page ? [page] : []), ...ours].map((t) => note(t, "project")).find(Boolean));
  if (problems.length) throw new Error(`This kit can't be drawn. ${problems.join(" ")}`);
  if (!page && !ours.length && !(await isEmpty())) throw new Error("This file has other work in it. Open a new, empty design file and draw there. Nothing was drawn.");
  const { font, styles } = await loadFonts(kit);
  const walk: Walk = { kit, write, tell, font, page, changes: [], tied: 0, plain: [], unexplained: [], variables: new Map(), styles: new Map(), keys: new Map(), tops: new Map(), made: new Set(), away: new Set(), asked: new Map(), underlined: new Set(), looks: new Set(kit.components.flatMap((c) => c.variants.map((v) => `${c.key}/${lookName(v.look)}`))), went: new Map(), theirs: new Map(), called: new Map() };

  if (!page && write) {
    walk.page = [figma.currentPage, ...figma.root.children].find((p) => !p.children.length) ?? figma.createPage();
    walk.page.name = "Design system";
  }
  // A Draw that was stopped came to an end nowhere, and may have left things larger than the room they stand in.
  const half = page !== null && keyOf(page) === "page" && note(page, "laid") === "";
  if (walk.page) await figma.setCurrentPageAsync(walk.page);
  if (walk.page && write && keyOf(walk.page) !== "page") {
    // First of all, so that a file drawn halfway is known as this project's.
    mark(walk.page, "page");
    keep(walk.page, "project", kit.project);
  }
  if (walk.page && write) keep(walk.page, "laid", "");
  await readVariables(walk);
  await readStyles(walk);
  await readPage(walk);
  readable(walk);
  await loadWritten(walk, styles);
  renameLooks(walk);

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
  const toDo = () => walk.changes.some((c) => c.what !== "gone");
  if (half && !toDo()) {
    walk.changes.push({ key: "page", what: "change", says: "The page: what the last Draw left is put in its place" });
    walk.unexplained.push({ layer: "The page", field: "place", value: "not laid out", reason: "the last Draw was stopped" });
  }
  if (!write) return walk;
  if (toDo()) {
    const stamp = walk.tops.get("stamp") as TextNode;
    const words = stampOf(kit, today);
    if (stamp.characters !== words) {
      stamp.characters = words;
      learn(stamp, "characters", words);
    }
    layOut(walk);
  }
  forgetUnasked(walk);
  keep(walk.page!, "laid", "yes");
  return walk;
}

/** The parts, looks and examples on the page that the kit no longer has, and what is left round one that is gone. */
function sayGone(walk: Walk) {
  const { components, examples } = walk.kit;
  for (const [key, n] of walk.tops) {
    if (key.startsWith("example/") && !examples.some((e) => e.key === key)) gone(walk, key, `The example ${n.name}`);
    const [part, what, ...look] = key.split("/");
    if (/^(heading|about|link|ground|name)$/.test(what) && part !== "foundations" && part !== "examples") {
      const over = what === "name" ? `${part}/${look.join("/")}` : part;
      const set = walk.tops.get(part) as ComponentSetNode | undefined;
      const stands = what === "name" ? set?.children.some((v) => keyOf(v) === over) : set;
      if (!stands && !walk.looks.has(over) && !components.some((c) => c.key === over)) gone(walk, key, n.name);
    }
    if (n.type !== "COMPONENT_SET") continue;
    const c = components.find((p) => p.key === key);
    if (!c) {
      gone(walk, key, n.name);
      continue;
    }
    const used = c.props.map((p) => anyPropertyOf(walk, n, p.name));
    for (const name of noted(n, "property/")) {
      const id = anyPropertyOf(walk, n, name);
      if (id && !used.includes(id) && n.componentPropertyDefinitions[id].type === "TEXT") gone(walk, `${key}/property/${name}`, `${c.name}: its property ${id.slice(0, id.lastIndexOf("#"))}`);
      // Deleted since, as it was told: nobody's change of the code's when the code has it again.
      if (!id && walk.write && !c.props.some((p) => p.name === name)) keep(n, `property/${name}`, "");
    }
    for (const v of n.children) {
      const look = keyOf(v).slice(key.length + 1);
      if ([...walk.went.values()].some((w) => w.id === v.id)) continue;
      if (withKey(n, keyOf(v))?.id !== v.id) walk.unexplained.push({ layer: `${c.name}, ${v.name}`, field: "layer", value: "there", reason: "the code doesn't have it" });
      if (look && !c.variants.some((k) => lookName(k.look) === look)) gone(walk, keyOf(v), `${c.name}, ${look}`);
    }
  }
}

/**
 * What the code changes in a token or a text style is said once: what is written about it, there and in the Foundations,
 * goes with it. What a person changed is always said.
 */
function brief(walk: Walk): Change[] {
  const rows = new Map([...walk.kit.variables, ...walk.kit.textStyles].map((t) => [t.key, rowKey(t.key)]));
  const said = new Set(walk.changes.filter((c) => !c.aside && c.what !== "make").map((c) => c.key));
  const shown = new Set(walk.changes.flatMap((c) => (c.what === "make" ? [] : rows.get(c.key) ?? [])));
  return walk.changes.filter((c) => {
    if (c.what !== "change") return true;
    if (c.aside) return !said.has(c.key) && said.add(c.key);
    // A row's key has three parts, and what the row holds has its row's key first.
    return !shown.has(c.key.split("/", 3).join("/"));
  });
}

/** The page the plugin drew on: the one it marked or, when someone deleted that, the one they moved its sections to. */
async function pageDrawnOn(): Promise<PageNode | null> {
  const marked = own(figma.root.children.filter((p) => keyOf(p) === "page"));
  if (marked) return marked;
  for (const p of figma.root.children) {
    await p.loadAsync();
    if (p.children.some((n) => keyOf(n).startsWith("section/"))) return p;
  }
  return null;
}

/** Whether the file holds nothing yet: no layers on any page, no variables, no text styles. */
async function isEmpty() {
  for (const p of figma.root.children) {
    await p.loadAsync();
    if (p.children.length) return false;
  }
  return !(await figma.variables.getLocalVariableCollectionsAsync()).length && !(await figma.getLocalTextStylesAsync()).length;
}
