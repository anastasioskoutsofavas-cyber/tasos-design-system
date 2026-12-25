// An icon or another drawing: imported from its svg, and known again by its pieces, wherever a person put them.
import type { Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { byKey, keep, keyOf, mark, note } from "./keys.ts";

/** A drawing in several colours has each piece's in its markup. */
export const painted = (layer: Layer) => !layer.fills && !layer.strokes;

/** A shape's drawing, with lines and fills where the code has them: their colours are tied once it is in Figma. */
function svgOf(layer: Layer) {
  const path = layer.path!;
  if (painted(layer)) return path;
  const shown = Number(layer.fields.width?.value ?? 1);
  const wide = Number(/viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)/.exec(path)?.[1] ?? shown);
  const line = Number(layer.fields.strokeWeight?.value ?? 0) * (wide / shown);
  const paint = `fill="${layer.fills?.length ? "#000" : "none"}" stroke="${layer.strokes?.length ? "#000" : "none"}" stroke-width="${Math.round(line * 1000) / 1000}"`;
  return path.replace("<svg ", `<svg ${paint} `);
}

/** A drawing in a few letters: Figma takes no more than 100 kB in one note, and an illustration can be longer. */
export function digest(layer: Layer): string {
  const svg = svgOf(layer);
  let sum = 2166136261;
  for (let i = 0; i < svg.length; i++) sum = Math.imul(sum ^ svg.charCodeAt(i), 16777619);
  return `${svg.length}/${(sum >>> 0).toString(36)}`;
}

const inside = (n: SceneNode) => ("children" in n && n.type !== "INSTANCE" ? (n.children as readonly SceneNode[]) : []);
const all = (n: SceneNode): SceneNode[] => inside(n).flatMap((c) => [c, ...all(c)]);
/** What paints: not the groups, nor what only masks the rest. */
const shown = (n: SceneNode): SceneNode[] => inside(n).flatMap((c) => ("isMask" in c && c.isMask ? [] : "children" in c ? shown(c) : [c]));
/** Those of the plugin's own, and not a person's double of one. */
const ours = (nodes: SceneNode[], key: string) => [...byKey(nodes.filter((n) => keyOf(n).startsWith(`${key}/drawing/`))).values()];

/** The pieces of a drawing that the code's colours go on. */
export const piecesOf = (n: SceneNode, key: string) => ours(shown(n), key) as VectorNode[];
/** What else a person put among them. */
export const strangersIn = (n: SceneNode, key: string): SceneNode[] => inside(n).flatMap((c) => (keyOf(c).startsWith(`${key}/drawing/`) ? strangersIn(c, key) : [c]));

/** The drawing as Figma reads it, every piece and group of it known as the plugin's own. */
export function imported(layer: Layer, key: string): FrameNode {
  const n = figma.createNodeFromSvg(svgOf(layer));
  const every = all(n);
  for (const [i, v] of every.entries()) mark(v, `${key}/drawing/${i}`);
  const pieces = shown(n);
  for (const [i, v] of pieces.entries()) v.name = pieces.length > 1 ? `drawing ${i + 1}` : "drawing";
  remember(n, layer, every.length);
  return n;
}

function remember(n: SceneNode, layer: Layer, pieces: number) {
  keep(n, "drawing", digest(layer));
  keep(n, "pieces", String(pieces));
}

/** What a frame's drawing was made of, if all of it is still there. Some draw nothing. */
export const drawnFrom = (n: SceneNode, key: string) => (ours(all(n), key).length === Number(note(n, "pieces")) ? note(n, "drawing") : "");

/** Puts the code's drawing where the old one lay. What a person added stays, and so what lay on top still does. */
export function redraw(n: FrameNode, layer: Layer, key: string) {
  const fresh = imported(layer, key);
  const old = ours(all(n), key);
  const at = Math.max(0, n.children.findIndex((c) => old.includes(c)));
  for (const v of strangersIn(n, key)) if (v.parent !== n) n.appendChild(v);
  for (const v of old) if (!v.removed) v.remove();
  const pieces = Number(note(fresh, "pieces"));
  for (const [i, v] of fresh.children.slice().entries()) n.insertChild(at + i, v);
  // One the kit gives no size is as large as its svg.
  const { width, height } = layer.fields;
  if (!width || !height) n.resizeWithoutConstraints(width ? n.width : fresh.width, height ? n.height : fresh.height);
  fresh.remove();
  remember(n, layer, pieces);
}
