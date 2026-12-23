// Draws a kit in the file that is open, or says what drawing it would do. Both are one walk over the kit: the plan is
// the walk without writing, so what a person says yes to is what is done.
import { checkKit, type Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, keyOf, mark, note } from "./keys.ts";
import { drawExamples, drawFoundations, drawParts, drawSections, fitSections, readPage } from "./sections.ts";
import type { Change, Walk } from "./settle.ts";
import { drawStyles, loadFonts, readStyles } from "./styles.ts";
import { drawVariables, readVariables } from "./variables.ts";

export interface Options {
  /** The day, as the stamp writes it. */
  today?: string;
  tell?: (text: string) => void;
}

/** What drawing the kit would make or change, in the order it would be done. */
export const plan = async (kit: Kit): Promise<Change[]> => (await walkOver(kit, false)).changes;

/** Draws the kit, and gives back what was made or changed. */
export const draw = async (kit: Kit, options: Options = {}): Promise<Change[]> => (await walkOver(kit, true, options)).changes;

export async function walkOver(kit: Kit, write: boolean, { today = "", tell = () => {} }: Options = {}): Promise<Walk> {
  const page = (figma.root.children.find((p) => keyOf(p) === "page") as PageNode | undefined) ?? null;
  const problems = checkKit(kit, page ? note(page, "project") : undefined);
  if (problems.length) throw new Error(`This kit can't be drawn. ${problems.join(" ")}`);
  if (!page && !(await isEmpty())) throw new Error("This file has other work in it. Open a new, empty design file and draw there. Nothing was drawn.");
  const font = await loadFonts(kit);
  const walk: Walk = { kit, write, tell, font, page, changes: [], tied: 0, plain: [], unexplained: [], variables: new Map(), styles: new Map(), keys: new Map(), tops: new Map(), underlined: new Set() };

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
  readPage(walk);

  tell("Drawing the variables");
  await drawVariables(walk);
  await drawStyles(walk);
  await drawSections(walk);
  tell("Drawing the foundations");
  await drawFoundations(walk, today);
  await drawParts(walk);
  tell("Drawing the examples");
  await drawExamples(walk);
  if (write && walk.changes.length) {
    fitSections(walk);
    const stamp = walk.tops.get("stamp") as TextNode;
    const words = `${kit.project} ${kit.version}, commit ${kit.commit}, drawn ${today}`;
    if (stamp.characters !== words) {
      stamp.characters = words;
      keep(stamp, "last", JSON.stringify({ ...JSON.parse(note(stamp, "last")), characters: words }));
    }
  }
  return walk;
}

/** Whether the file holds nothing yet: no layers on any page, no variables, no text styles. */
async function isEmpty() {
  for (const p of figma.root.children) {
    await p.loadAsync();
    if (p.children.length) return false;
  }
  return !(await figma.variables.getLocalVariableCollectionsAsync()).length && !(await figma.getLocalTextStylesAsync()).length;
}
