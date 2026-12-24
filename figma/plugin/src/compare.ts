// Compare: each look of each part against the code. The sizes are measured here; the pictures are for a person's eye,
// the code's from the kit's folder and Figma's its own export.
import { lookName, type Kit, type Rgba } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keyOf } from "./keys.ts";
import { say } from "./settle.ts";

export interface Size {
  width: number;
  height: number;
}

export interface Compared {
  part: string;
  look: string;
  /** Where the code's picture is in the kit's folder. */
  picture: string;
  code: Size;
  /** Null when the look isn't on the page. */
  figma: Size | null;
  ok: boolean;
}

export interface Picture extends Size {
  png: Uint8Array;
  /** From the part's own corner: less than nothing when something sticks out of it. */
  x: number;
  y: number;
  paper: string;
}

/** What two sizes may differ by, and what each piece of text may add to a width: browsers and Figma set type apart. */
const NEAR = 0.5;
const TEXT = 1;
const within = (a: number, b: number, by: number) => Math.abs(a - b) <= by + 1e-6;

const looksOf = (kit: Kit) => kit.components.flatMap((part) => part.variants.map((variant) => ({ part, variant })));

/** The drawn looks, by key, on whichever page they are. A look counts only where it belongs: in its part's set. */
async function drawnLooks() {
  const found = new Map<string, ComponentNode>();
  const own = (p: PageNode) => (keyOf(p) === "page" ? 0 : 1);
  for (const page of [...figma.root.children].sort((a, b) => own(a) - own(b))) {
    await page.loadAsync();
    for (const node of page.findAllWithCriteria({ types: ["COMPONENT"] })) {
      const key = keyOf(node);
      if (key && !found.has(key) && node.parent?.type === "COMPONENT_SET") found.set(key, node);
    }
  }
  return found;
}

export async function compareSizes(kit: Kit): Promise<Compared[]> {
  const drawn = await drawnLooks();
  return looksOf(kit).map(({ part, variant: { look, size, texts, picture } }) => {
    const node = drawn.get(`${part.key}/${lookName(look)}`);
    const real = node ? { width: node.width, height: node.height } : null;
    return {
      part: part.name,
      look: lookName(look),
      picture,
      code: { width: size.width, height: size.height },
      figma: real,
      ok: real !== null && within(real.width, size.width, NEAR + texts * TEXT) && within(real.height, size.height, NEAR),
    };
  });
}

/** The paper of a theme, through any links to the colour itself. */
function paperOf(kit: Kit, theme: string) {
  const byKey = new Map(kit.variables.map((v) => [v.key, v.value]));
  let value = byKey.get(`Colour ${theme.toLowerCase()}/${kit.ground.paper}`);
  while (typeof value === "object" && "link" in value) value = byKey.get(value.link);
  return say(value as Rgba);
}

/** Figma's own picture of one look, by its place in `compareSizes`, at twice its size as the code's are. */
export async function pictureOf(kit: Kit, at: number): Promise<Picture | null> {
  const one = looksOf(kit)[at];
  const node = one && (await drawnLooks()).get(`${one.part.key}/${lookName(one.variant.look)}`);
  if (!node) return null;
  const own = node.absoluteBoundingBox!;
  const seen = node.absoluteRenderBounds ?? own;
  const png = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
  return { png, x: seen.x - own.x, y: seen.y - own.y, width: seen.width, height: seen.height, paper: paperOf(kit, one.variant.look.Theme) };
}
