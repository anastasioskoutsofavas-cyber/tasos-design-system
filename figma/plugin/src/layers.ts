// A layer of the kit as a layer in Figma: made if it isn't there, then brought to what the kit says, then its own layers.
import { lookName, type Kit, type Layer, type Look, type Rgba, type Value } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { digest, drawnFrom, imported, painted, piecesOf, redraw, strangersIn } from "./drawings.ts";
import { isRow, keep, keyOf, mark, note, own } from "./keys.ts";
import { lookIn, nameOf, strayLook } from "./looks.ts";
import { paintSetting, shadowSetting, shownOf } from "./paint.ts";
import { numberIn, propertyOf } from "./properties.ts";
import { gone, had, reason, same, sayTheirs, settle, single, type Held, type Setting, type Walk } from "./settle.ts";
import { filledByHand, isBare, isStart, slotIn, slotSetting, start } from "./slots.ts";
import { calledFont } from "./styles.ts";

type Fields = Layer["fields"];
/** A layer that may have a key of its own, by which it is found wherever it stands, in place of one made of its place. */
export type Keyed = Layer & { key?: string };
type Parent = SceneNode & ChildrenMixin;
type Frame = FrameNode | ComponentNode | SlotNode;
type Shaped = Frame | RectangleNode | VectorNode;

const CORNERS = ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"] as const;
const SIDES = ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"] as const;

/** A plain value, with why. */
export const plainly = <T>(value: T, plain = "layout"): Value<T> => ({ value, plain });
/** A tie to a colour. Its value is the variable's. */
export const tiedTo = (tie: string): Value<Rgba> => ({ value: { r: 0, g: 0, b: 0, a: 1 }, tie });

interface At {
  parent: BaseNode & ChildrenMixin;
  index: number;
  key: string;
  /** What it is called to a person: "Chip, Theme=Light, Fill=Step". */
  label: string;
  /** Its part was just made, which was said already. */
  quiet?: boolean;
  /** On the page by itself, not in a part: a person may hide it. */
  loose?: boolean;
  /** What is there under its key, but of another kind. */
  old?: SceneNode | null;
}

const laid = (layer: Layer) => Boolean(layer.kind === "slot" || layer.layers?.length || layer.fields.layoutMode);

const isDrawing = (n: SceneNode) => n.type === "FRAME" && note(n, "drawing") !== "";
/** Whether it is a box, with or without something in it: those have the same fields. */
const isBox = (n: SceneNode) => ["FRAME", "RECTANGLE", "SLOT"].includes(n.type) && !isDrawing(n);
/** Whether a layer in Figma is of the kind the kit has: one of another kind can't be given its values. */
function fits(layer: Layer, n: SceneNode) {
  const drawing = isDrawing(n);
  if (layer.kind === "frame") return laid(layer) ? n.type === "FRAME" && !drawing : n.type === "RECTANGLE";
  return layer.kind === "shape" ? drawing : n.type === { text: "TEXT", copy: "INSTANCE", slot: "SLOT" }[layer.kind];
}
const KINDS = { frame: "a frame", shape: "a drawing", text: "text", copy: "a copy", slot: "a slot" };

/** The kit's own layer in what holds it, by its key and its kind. */
export const mine = (parent: ChildrenMixin, key: string, layer: Layer) => own((parent.children as readonly SceneNode[]).filter((n) => keyOf(n) === key && fits(layer, n))) ?? null;

/** What can hold layers, of a part's own. What a copy holds is its part's. */
const HOLDS = ["FRAME", "COMPONENT", "SLOT", "GROUP", "BOOLEAN_OPERATION", "SECTION"];
/** Every layer under this one, but not what copies hold. */
const under = (n: ChildrenMixin): SceneNode[] => (n.children as readonly SceneNode[]).flatMap((c) => [c, ...(HOLDS.includes(c.type) ? under(c as Parent) : [])]);

/** The kit's own layer where a person moved it, somewhere else in its part. */
function strayed(parent: Parent, key: string, layer: Layer) {
  let root: BaseNode | null = parent;
  if (!inCopy(parent)) while (root && root.type !== "COMPONENT") root = root.parent;
  return (root && own(under(root as ComponentNode).filter((n) => keyOf(n) === key && fits(layer, n)))) || null;
}

const keyIn = (at: At, l: Keyed) => l.key ?? `${at.key}/${l.name}`;
/** What a layer holds that the one made in its place holds too. */
const goingOver = (old: SceneNode, layer: Layer, at: At) => new Map((layer.layers ?? []).flatMap((l) => {
  const n = HOLDS.includes(old.type) && layer.kind !== "copy" && mine(old as Parent, keyIn(at, l), l);
  return n ? [[l, n] as const] : [];
}));
/** Whether a layer holds anything of a person's, but for what goes over: a layer of their own, or one in a copy's slot. */
function holdsTheirs(walk: Walk, n: SceneNode, key: string, over: readonly SceneNode[] = []): boolean {
  if (n.type === "INSTANCE") return filledByHand(walk, n);
  if (!HOLDS.includes(n.type)) return false;
  return (n as Parent).children.some((c) => !over.some((o) => o.id === c.id) && (!keyOf(c).startsWith(`${key}/`) || holdsTheirs(walk, c, key)));
}

/** Everything the plugin noted of a layer, read from the layer alone: for one the code has no more. */
function seenOf(walk: Walk, n: SceneNode): Setting[] {
  const as = (field: string, now: Setting["now"], called?: string): Setting => ({ field, ...(called && { called }), want: null, now, set: () => {} });
  const read = (field: string, into: readonly string[] = [field]) => as(field, () => heldBy(walk, n, into));
  const own = [shown(n)];
  if ("fills" in n) own.push(paintSetting(walk, n, "fills", []));
  if ("strokes" in n) own.push(paintSetting(walk, n as Shaped, "strokes", []));
  if ("effects" in n) own.push(shadowSetting(walk, n, []));
  if (n.type === "TEXT") own.push(as("textStyle", () => ({ tie: walk.keys.get(String(n.textStyleId)) ?? "none of the kit's" })));
  else if (n.type !== "VECTOR") own.push(read("cornerRadius", CORNERS), read("strokeWeight", SIDES));
  if (n.type === "INSTANCE") {
    const words = Object.entries(propertiesOf(n)).filter(([, p]) => p.type === "TEXT");
    const look = async () => {
      const main = await n.getMainComponentAsync();
      return (main && keyOf(main)) || "a part the code doesn't have";
    };
    own.push(as("look", look), ...words.map(([id, p]) => as(`property ${numberIn(id)}`, () => p.value as string, id.slice(0, id.lastIndexOf("#")))));
  }
  // The rest is noted as Figma has it, but for what it keeps in a form of its own. A layer's name is anyone's.
  const rest = Object.keys(had(n)).filter((f) => f in n && !own.some((s) => s.field === f) && !["constraints", "fontName", "name"].includes(f));
  return [...own, ...rest.map((f) => read(f))];
}

/** Says what a person did to a layer that goes, for the code has another in its place, and to those that go with it. */
async function sayGoing(walk: Walk, n: SceneNode, label: string, key: string, over: readonly SceneNode[], settings = seenOf(walk, n)) {
  await sayTheirs(walk, n, label, key, settings);
  if (isDrawing(n)) for (const v of piecesOf(n, key)) await sayTheirs(walk, v, label, key, seenOf(walk, v));
  else if (HOLDS.includes(n.type)) for (const c of (n as Parent).children) {
    const its = keyOf(c);
    if (its.startsWith(`${key}/`) && !over.some((o) => o.id === c.id)) await sayGoing(walk, c, `${label}, ${its.slice(key.length + 1)}`, its, over);
  }
}

/** Draws a layer and all it holds, or says what it would do. Without `write`, a layer that isn't there is null. */
export async function drawLayer(walk: Walk, node: SceneNode | null, layer: Layer, at: At): Promise<SceneNode | null> {
  let quiet = at.quiet ?? false;
  if (node && layer.kind === "slot" && walk.write && isBare(node as SlotNode)) {
    // Its property was deleted, which is said of its part: another in its place takes all it holds.
    const old = node as SlotNode;
    node = made(walk, layer, { ...at, index: at.parent.children.indexOf(old) });
    for (const n of old.children.slice()) (node as SlotNode).appendChild(n);
    old.remove();
    quiet = true;
  }
  if (!node) {
    const { old } = at;
    const over = old ? goingOver(old, layer, at) : new Map<Keyed, SceneNode>();
    const stays = old ? holdsTheirs(walk, old, at.key, [...over.values()]) : false;
    if (old) {
      walk.changes.push({ key: at.key, what: "change", says: `${at.label} is now ${KINDS[layer.kind]}${stays ? ". What was there holds something of yours, so it stays beside it" : ""}` });
      const boxes = isBox(old) && (layer.kind === "frame" || layer.kind === "slot");
      if (!stays) await sayGoing(walk, old, at.label, at.key, [...over.values()], boxes ? settingsOf(walk, { ...layer, kind: "frame" }, old, at.key) : undefined);
    } else if (!quiet) walk.changes.push({ key: at.key, what: "make", says: at.label });
    if (!walk.write) {
      walk.unexplained.push({ layer: at.label, field: "layer", value: old ? "of another kind" : "not there", reason: "the code has it" });
      await comeAlong(walk, layer.layers ?? [], at, over);
      return null;
    }
    node = made(walk, layer, at);
    // With nothing in between, so that a stop never leaves both. Without its key it is a layer of the person's own.
    for (const n of over.values()) (node as Parent).appendChild(n);
    if (stays) keep(old!, "key", "");
    else old?.remove();
    quiet = true;
  }
  const inRow = !at.loose && (layer.place ?? "row") === "row" && inARow(node);
  await settle(walk, node, at.label, at.key, [...(at.loose ? [] : [shown(node, layer.hidden)]), ...(inRow ? [rowSetting(node as Frame, true)] : []), ...settingsOf(walk, layer, node, at.key)], quiet);
  if (layer.kind === "shape") {
    for (const v of piecesOf(node, at.key)) await settle(walk, v, at.label, at.key, lineSettings(walk, layer, v), quiet);
    for (const n of strangersIn(node, at.key)) {
      // A part can have been a box before it was a drawing.
      if (keyOf(n).startsWith(`${at.key}/`)) gone(walk, keyOf(n), `${at.label}, ${n.name}`);
      else walk.unexplained.push({ layer: `${at.label}, ${n.name}`, field: "layer", value: "there", reason: "the code doesn't have it" });
    }
  }
  const inside = { ...at, quiet };
  if (layer.kind !== "copy" && laid(layer)) await drawInside(walk, node as Parent, layer.layers ?? [], inside);
  const part = layer.kind === "copy" ? (walk.tops.get(layer.of!) as ComponentSetNode | undefined) : undefined;
  for (const [name, held] of Object.entries(layer.slots ?? {})) {
    const property = part && propertyOf(walk, part, name);
    const slot = property ? slotIn(node as InstanceNode, property) : null;
    if (!property || !slot) {
      if (walk.write) throw new Error(`${at.label} has no slot ${name} to fill. Draw again to put it back.`);
      // It is made with its part, and what goes in it comes with that.
      for (const l of held) await drawLayer(walk, null, l, { ...inside, key: `${at.key}/${l.name}`, label: `${at.label}, ${l.name}` });
      continue;
    }
    await settle(walk, node, at.label, at.key, [start(walk, slot, name, layer.of!, quiet)], quiet);
    await drawInside(walk, slot, held, { ...inside, key: `${at.key}/${numberIn(property)}` }, { copy: node as InstanceNode, of: layer.of!, name, number: numberIn(property) });
  }
  // A slot an older kit filled and this one leaves to the part: what was drawn there is said, like all the code no longer has.
  for (const p of part ? propsOf(walk, layer) : []) {
    const property = p.kind === "SLOT" && !layer.slots?.[p.name] && propertyOf(walk, part!, p.name);
    const slot = property && `order of ${numberIn(property)}` in had(node) ? slotIn(node as InstanceNode, property) : null;
    if (property && slot) await drawInside(walk, slot, [], { ...inside, key: `${at.key}/${numberIn(property)}` }, { copy: node as InstanceNode, of: layer.of!, name: p.name, number: numberIn(property) });
  }
  // How far it is from a side is known once it holds what it holds.
  if (layer.place === "centred" || layer.place === "own") await settle(walk, node, at.label, at.key, placeSettings(layer, node as Frame), quiet);
  return node;
}

/** Makes a layer, named, keyed and in its place with nothing in between, so that a stop never leaves a stray one. */
function made(walk: Walk, layer: Layer, at: At): SceneNode {
  const node = create(walk, layer, at);
  mark(node, at.key);
  walk.made.add(node.id);
  // Figma names a slot after its property.
  node.name = layer.kind === "slot" ? layer.prop! : layer.name;
  // A new slot can be where it belongs already, after everything else.
  const last = at.parent.children.length - (node.parent?.id === at.parent.id ? 1 : 0);
  if (node.parent?.id !== at.parent.id || at.index < last) at.parent.insertChild(Math.min(at.index, last), node);
  return node;
}

const inARow = (n: SceneNode) => Boolean(n.parent && "layoutMode" in n.parent && n.parent.layoutMode !== "NONE");
/** Whether a layer stands in the row of what holds it, or out of it. */
function rowSetting(n: Frame, inside: boolean): Setting {
  const say = (it: boolean) => (it ? "in its row" : "out of its row");
  return { field: "place", want: say(inside), now: () => say(n.layoutPositioning !== "ABSOLUTE"), set: () => void (n.layoutPositioning = inside ? "AUTO" : "ABSOLUTE") };
}

/** On by default. The browser shows no part that is hidden, so none in the kit is. */
const shown = (n: SceneNode, hidden = false): Setting => ({ field: "visible", want: hidden ? "hidden" : "shown", now: () => (n.visible ? "shown" : "hidden"), set: () => void (n.visible = !hidden) });

/**
 * A layer of the kit's that stands somewhere else: one known by itself, or one a person moved within its part. That it
 * does is said. What they did to it is its own to say, however new what is to hold it.
 */
function elsewhere(walk: Walk, parent: Parent, child: Keyed, label: string, at: At): SceneNode | null {
  const key = keyIn(at, child);
  const known = child.key ? walk.tops.get(child.key) : undefined;
  const node = known ? (fits(child, known) ? known : null) : at.loose ? null : strayed(parent, key, child);
  if (!node) return null;
  walk.away.add(node.id);
  // One known by itself changes places when the code's name for it does, so it isn't said to be a person's doing.
  if (!child.key) walk.changes.push({ key, what: "by hand", says: `${label}: its place was changed by hand` });
  else if (!at.quiet) walk.changes.push({ key, what: "change", says: `${label}: put in its place` });
  walk.unexplained.push({ layer: label, field: "layer", value: "in another place", reason: `the code has it in ${at.label}` });
  return node;
}

/** In a plan, what is to go into a layer that is still to be made: what goes over from the one in its place, and what stands elsewhere. */
async function comeAlong(walk: Walk, layers: Keyed[], at: At, over = new Map<Keyed, SceneNode>()) {
  for (const child of layers) {
    const [key, label] = [keyIn(at, child), `${at.label}, ${child.name}`];
    const node = over.get(child) ?? (at.old ? null : elsewhere(walk, at.parent as Parent, child, label, { ...at, quiet: true }));
    if (node) await drawLayer(walk, node, child, { ...at, key, label, quiet: false, old: null });
    else await comeAlong(walk, child.layers ?? [], { ...at, key, label });
  }
}

/** Draws what a layer holds, or a slot of a copy, each in its place. What a person added there stays, and Check names it. */
async function drawInside(walk: Walk, parent: Parent, layers: Keyed[], at: At, slot?: { copy: InstanceNode; of: string; name: string; number: string }) {
  const keyFor = (l: Keyed) => keyIn(at, l);
  // Looked up again each time: a slot in a copy is drawn anew when it first changes.
  const there = (l: Layer) => mine(parent, keyFor(l), l);
  for (const [index, child] of layers.entries()) {
    const key = keyFor(child);
    const label = `${at.label}, ${child.name}`;
    let node = there(child);
    const away = node ? null : elsewhere(walk, parent, child, label, at);
    if (away) {
      if (walk.write) parent.insertChild(Math.min(index, parent.children.length), away);
      node = walk.write ? there(child) : away;
    }
    const old = node ? null : (parent.children.find((c) => keyOf(c) === key) ?? null);
    // One that came along isn't new, however new what holds it: a person may have been in it.
    const quiet = at.quiet && !node;
    const drawn = await drawLayer(walk, node, child, { parent, index, key, label, quiet, loose: at.loose, old });
    if (drawn && child.key) await settle(walk, drawn, label, key, [{ field: "name", want: child.name, theirs: true, now: () => drawn.name, set: () => void (drawn.name = child.name) }], quiet);
  }
  const known = new Set(layers.map(keyFor));
  const ours = new Set(layers.flatMap((l) => there(l)?.id ?? []));
  for (const n of parent.children) {
    if (ours.has(n.id) || walk.away.has(n.id) || (slot && isStart(walk, slot.of, n))) continue;
    // Of another kind, and said already.
    if (known.has(keyOf(n)) && !walk.write && !layers.some((l) => keyFor(l) === keyOf(n) && there(l))) continue;
    // Another group's, or its token is gone: said where the Foundations are drawn.
    if (isRow(keyOf(n)) && !known.has(keyOf(n))) continue;
    if (keyOf(n).startsWith(`${at.key}/`) && !known.has(keyOf(n))) gone(walk, keyOf(n), `${at.label}, ${n.name}`);
    else walk.unexplained.push({ layer: `${at.label}, ${n.name}`, field: "layer", value: "there", reason: "the code doesn't have it" });
  }
  const now = () => {
    const names = new Map(layers.map((l) => [there(l)?.id, l.name]));
    return parent.children.flatMap((n) => names.get(n.id) ?? []);
  };
  const has = now();
  await settle(walk, slot?.copy ?? parent, at.label, at.key, [{
    field: slot ? `order of ${slot.number}` : "order",
    ...(slot ? { called: `order of ${slot.name}` } : {}),
    want: layers.flatMap((l) => (has.includes(l.name) ? l.name : [])).join(", "),
    now: () => now().join(", "),
    // Only ours change places, among the places they have: what a person put between them stays there.
    set: () => {
      const all = layers.flatMap((l) => (there(l) ? { l, n: there(l)! } : []));
      const row = parent.children.map((c) => (all.some(({ n }) => n.id === c.id) ? null : c.id));
      for (const [i, theirs] of row.entries()) {
        if (theirs) continue;
        const { l, n } = all.shift()!;
        // A slot in a copy is drawn anew when it first changes.
        const it = n.removed ? there(l)! : n;
        const next = row.slice(i).find(Boolean);
        if (next) parent.insertChild(parent.children.findIndex((c) => c.id === next), it);
        else parent.appendChild(it);
      }
    },
    // A token that comes back stands last until then, which is nobody's doing, and a group's names are many.
    ...(layers.some((l) => l.key) ? { figmas: true, says: "is put as the code has it" } : {}),
  }], at.quiet);
  // One kept to both sides, or a ring inside, came while what holds it was still small: now that all is in, once more.
  if (walk.write) for (const l of layers) {
    const n = l.place === "own" || l.place === "outside" ? there(l) : null;
    if (n) await settle(walk, n, `${at.label}, ${l.name}`, keyFor(l), (l.place === "own" ? placeSettings : ringSettings)(l, n as Frame), true);
  }
}

const inCopy = (n: BaseNode | null): boolean => n !== null && (n.type === "INSTANCE" || inCopy(n.parent));

/** The variant a copy copies, if it is there. One that is out of its part goes back into it. */
function lookFor(walk: Walk, of: string, look: Look) {
  const set = walk.tops.get(of) as ComponentSetNode | undefined;
  const key = `${of}/${lookName(look)}`;
  return (set && lookIn(walk, set, key)) ?? strayLook(walk, key, nameOf(walk, of, look));
}
function original(walk: Walk, of: string, look: Look): ComponentNode {
  const found = lookFor(walk, of, look);
  if (!found) throw new Error(`There is no ${of} with ${lookName(look)} to copy. Draw again to put it back.`);
  return found;
}

function create(walk: Walk, layer: Layer, at: At): SceneNode {
  if (layer.kind === "slot") {
    let parent: BaseNode = at.parent;
    // Only the part itself can make one. In a box of the part, it is moved there.
    while (parent.type !== "COMPONENT") parent = parent.parent!;
    return parent.createSlot();
  }
  if (layer.kind === "copy") return original(walk, layer.of!, layer.look!).createInstance();
  if (layer.kind === "shape") return imported(layer, at.key);
  if (layer.kind === "text") {
    const t = figma.createText();
    const from = layer.style ? walk.kit.textStyles.find((s) => s.key === layer.style)!.fields : layer.fields;
    // The font first: words can only be written in one that is loaded, and a new text is in Figma's own.
    t.fontName = walk.font(String(from.fontFamily.value), Number(from.fontWeight.value)).font;
    t.characters = layer.words ?? "";
    return t;
  }
  if (!laid(layer)) return figma.createRectangle();
  const f = figma.createFrame();
  f.layoutMode = "HORIZONTAL";
  return f;
}

function settingsOf(walk: Walk, layer: Layer, node: SceneNode, key: string): Setting[] {
  if (layer.kind === "copy") return copySettings(walk, layer, node as InstanceNode);
  if (layer.kind === "text") return textSettings(walk, layer, node as TextNode);
  if (layer.kind === "shape") return shapeSettings(walk, layer, node as FrameNode, key);
  const n = node as Frame | RectangleNode;
  return [...(laid(layer) ? layoutSettings(walk, layer.fields, n as Frame) : []), ...sizeSettings(walk, layer, n), ...paintSettings(walk, layer, n), ...(layer.place === "outside" ? ringSettings(layer, n) : []), ...(layer.kind === "slot" ? [slotSetting(walk, node as SlotNode, layer.prop!)] : [])];
}

/** What a field of a layer holds, tied or plain, whichever of Figma's fields it is kept in. */
function heldBy(walk: Walk, node: SceneNode, fields: readonly string[]): Held {
  const bound = ((node as FrameNode).boundVariables ?? {}) as Record<string, VariableAlias | VariableAlias[] | undefined>;
  const values = fields.map((f): Held => {
    const b = bound[f];
    const tie = Array.isArray(b) ? b[0] : b;
    if (tie) return { tie: walk.keys.get(tie.id) ?? "a variable that isn't the kit's" };
    const v = (node as unknown as Record<string, unknown>)[f];
    return v === undefined ? null : single(v);
  });
  return values.every((v) => JSON.stringify(v) === JSON.stringify(values[0])) ? values[0] : values;
}

/** A setting for a field that can be tied to a variable. Without a value in the kit, it holds what Figma starts with. */
function tieable(walk: Walk, node: SceneNode, field: string, v: Value<string | number> | undefined, start: Held, write: (n: number | null) => void, into: readonly string[] = [field]): Setting {
  const n = node as FrameNode;
  return {
    field,
    want: v ? (v.tie ? { tie: v.tie } : v.value) : start,
    why: reason(v),
    now: () => heldBy(walk, node, into),
    set: () => {
      if (v?.tie) return into.forEach((f) => n.setBoundVariable(f as VariableBindableNodeField, walk.variables.get(v.tie)!));
      const bound = (n.boundVariables ?? {}) as Record<string, unknown>;
      for (const f of into) if (bound[f]) n.setBoundVariable(f as VariableBindableNodeField, null);
      write(v ? Number(v.value) : (start as number | null));
    },
  };
}

function layoutSettings(walk: Walk, fields: Fields, n: Frame): Setting[] {
  const word = (field: "layoutMode" | "primaryAxisAlignItems" | "counterAxisAlignItems", start: string): Setting => ({
    field,
    want: fields[field]?.value ?? start,
    now: () => n[field],
    set: () => void ((n as unknown as Record<string, unknown>)[field] = fields[field]?.value ?? start),
  });
  const yes = (field: "clipsContent" | "strokesIncludedInLayout", want: boolean): Setting => ({ field, want, now: () => n[field], set: () => void (n[field] = want) });
  return [
    word("layoutMode", "HORIZONTAL"),
    word("primaryAxisAlignItems", "MIN"),
    word("counterAxisAlignItems", "MIN"),
    yes("clipsContent", fields.overflow?.value === "HIDDEN"),
    // A line that says which side it lies on is a shadow in the code, which takes no room.
    yes("strokesIncludedInLayout", !fields.strokeAlign),
    ...(["paddingLeft", "paddingRight", "paddingTop", "paddingBottom", "itemSpacing"] as const).map((f) => tieable(walk, n, f, fields[f], 0, (v) => void (n[f] = v ?? 0))),
  ];
}

// Resizing fixes both sizes. The one that isn't meant goes back to what it was. An empty row has no height yet, and Figma
// refuses a size of nothing.
const some = (size: number) => Math.max(size, 0.01);
function wide(n: Shaped, v: number) {
  const down = n.layoutSizingVertical;
  n.resize(some(v), some(n.height));
  if (down !== "FIXED") n.layoutSizingVertical = down;
}
function tall(n: Shaped, v: number) {
  const across = n.layoutSizingHorizontal;
  n.resize(some(n.width), some(v));
  if (across !== "FIXED") n.layoutSizingHorizontal = across;
}

/** Whether a layer out of the row keeps its distance from both sides, across or down: they then make its size. */
const spans = (fields: Fields, down = false) => Boolean(down ? fields.top && fields.bottom : fields.left && fields.right);

function sizeSettings(walk: Walk, layer: Layer, n: Shaped): Setting[] {
  const { fields } = layer;
  const settings: Setting[] = [];
  if (fields.width) settings.push(tieable(walk, n, "width", fields.width, null, (v) => wide(n, v!)));
  if (fields.height) settings.push(tieable(walk, n, "height", fields.height, null, (v) => tall(n, v!)));
  for (const f of ["minWidth", "maxWidth", "minHeight", "maxHeight"] as const) {
    if (laid(layer) || fields[f] || n[f] !== null) settings.push(tieable(walk, n, f, fields[f], null, (v) => void (n[f] = v)));
  }
  const fill = fields.layoutSizingHorizontal?.value as "FILL" | undefined;
  if (laid(layer) || fill) {
    const across = fill ?? (fields.width || spans(fields) ? "FIXED" : "HUG");
    const down = (fields.layoutSizingVertical?.value as "FILL" | undefined) ?? (fields.height || spans(fields, true) ? "FIXED" : "HUG");
    // A size still to be given fixes its side, so that it is all there is to say.
    const given = (field: "width" | "height") => settings.some((s) => s.field === field && !same(s.now() as Held, s.want));
    settings.push({ field: "layoutSizingHorizontal", want: across, now: () => (given("width") ? "FIXED" : n.layoutSizingHorizontal), set: () => void (n.layoutSizingHorizontal = across) });
    if (laid(layer)) settings.push({ field: "layoutSizingVertical", want: down, now: () => (given("height") ? "FIXED" : n.layoutSizingVertical), set: () => void (n.layoutSizingVertical = down) });
  }
  return settings;
}

function paintSettings(walk: Walk, layer: Layer, n: Frame | RectangleNode): Setting[] {
  const { fields } = layer;
  const settings = [paintSetting(walk, n, "fills", layer.fills ?? []), paintSetting(walk, n, "strokes", layer.strokes ?? []), shadowSetting(walk, n, layer.shadows ?? [])];
  if (layer.strokes?.length) {
    const side = (fields.strokeAlign?.value ?? "INSIDE") as "INSIDE" | "OUTSIDE";
    settings.push({ field: "strokeAlign", want: side, why: reason(fields.strokeAlign), now: () => n.strokeAlign, set: () => void (n.strokeAlign = side) });
    if (SIDES.some((s) => fields[s])) for (const s of SIDES) settings.push(tieable(walk, n, s, fields[s], 0, (v) => void (n[s] = v ?? 0)));
    else settings.push(lineWidth(walk, layer, n));
  }
  if (CORNERS.some((c) => fields[c])) for (const c of CORNERS) settings.push(tieable(walk, n, c, fields[c], 0, (v) => void (n[c] = v ?? 0)));
  else settings.push(tieable(walk, n, "cornerRadius", fields.cornerRadius, 0, (v) => void (n.cornerRadius = v ?? 0), CORNERS));
  const smooth = Number(fields.cornerSmoothing?.value ?? 0);
  settings.push({ field: "cornerSmoothing", want: smooth, why: reason(fields.cornerSmoothing), now: () => n.cornerSmoothing, set: () => void (n.cornerSmoothing = smooth) });
  settings.push(tieable(walk, n, "opacity", fields.opacity, 1, (v) => void (n.opacity = v ?? 1)));
  return settings;
}

const lineWidth = (walk: Walk, layer: Layer, n: Shaped) => tieable(walk, n, "strokeWeight", layer.fields.strokeWeight, 1, (v) => void (n.strokeWeight = v ?? 1), n.type === "VECTOR" ? undefined : SIDES);

/** What a layer out of the row keeps its distance from as what holds it grows, across and down. */
const pinSetting = (n: Frame, horizontal: ConstraintType, vertical: ConstraintType): Setting => ({
  field: "constraints",
  want: `${horizontal} ${vertical}`,
  now: () => `${n.constraints.horizontal} ${n.constraints.vertical}`,
  set: () => void (n.constraints = { horizontal, vertical }),
});

const WAYS = [
  { at: "x", size: "width", near: "left", far: "right", middle: "middleX", says: "middle, across", resize: wide },
  { at: "y", size: "height", near: "top", far: "bottom", middle: "middleY", says: "middle, down", resize: tall },
] as const;

/** A layer out of the row: as far from the sides it keeps to, or from the middle, as the code has it, whatever the size of either. */
function placeSettings(layer: Layer, n: Frame): Setting[] {
  const fields: Fields = layer.place === "centred" ? { middleX: plainly(0), middleY: plainly(0) } : layer.fields;
  const [across, down] = WAYS.map(({ near, far, middle }): ConstraintType => (fields[middle] ? "CENTER" : !fields[far] ? "MIN" : fields[near] ? "STRETCH" : "MAX"));
  return [rowSetting(n, false), pinSetting(n, across, down), ...WAYS.flatMap(({ at, size, near, far, middle, says, resize }): Setting[] => {
    const left = () => (n.parent as Frame)[size] - n[size];
    const [a, b, c] = [near, far, middle].map((f) => fields[f] && Number(fields[f].value));
    const set = () => {
      if (a !== undefined && b !== undefined) {
        resize(n, (n.parent as Frame)[size] - a - b);
        // Words that are cut short keep their height to themselves as they are resized, and would be whole if they were told to.
        const words = n as unknown as TextNode;
        if (words.type === "TEXT" && words.textAutoResize !== "HEIGHT") words.textAutoResize = "HEIGHT";
      }
      n[at] = a ?? (b === undefined ? left() / 2 + c! : left() - b);
    };
    const from = (want: number | undefined, v: Value<unknown> | undefined, side: string, far: () => number): Setting[] =>
      want === undefined ? [] : [{ field: `distance from the ${side}`, want, why: reason(v), now: () => (Math.abs(far() - want) <= 0.5 ? want : far()), set }]; // Figma may put it on a whole pixel.
    return [...from(a, fields[near], near, () => n[at]), ...from(b, fields[far], far, () => left() - n[at]), ...from(c, fields[middle], says, () => n[at] - left() / 2)];
  })];
}

/** The keyboard's ring: outside its part by its distance and its own line, and as wide as the part whatever its words. */
function ringSettings(layer: Layer, n: Frame | RectangleNode): Setting[] {
  const line = Number(layer.fields.strokeWeight.value);
  const up = () => n.parent as Frame;
  const [x, y] = [layer.fields.insetX, layer.fields.insetY];
  // One inside its part goes no deeper than the middle, as in a browser.
  const wants = () => [Math.max(Number(x.value), -up().width / 2), Math.max(Number(y.value), -up().height / 2)];
  const place = (): void => {
    const [w, h] = [up().width, up().height];
    const [across, down] = wants().map((v) => v + line);
    n.resize(w + 2 * across, h + 2 * down);
    n.x = -across;
    n.y = -down;
  };
  const both = (a: number, b: number): Held => (Math.abs(a - b) <= 0.02 ? a : [a, b]);
  return [
    rowSetting(n as Frame, false),
    pinSetting(n as Frame, "STRETCH", "STRETCH"),
    { field: "insetX", want: wants()[0], why: x.plain, now: () => both(-n.x - line, n.width + n.x - up().width - line), set: place },
    { field: "insetY", want: wants()[1], why: y.plain, now: () => both(-n.y - line, n.height + n.y - up().height - line), set: place },
  ];
}

function shapeSettings(walk: Walk, layer: Layer, n: FrameNode, key: string): Setting[] {
  return [
    // A part can be a drawing itself, whose pieces stand where they are drawn.
    { field: "layoutMode", want: "NONE", now: () => n.layoutMode, set: () => void (n.layoutMode = "NONE") },
    // Its size first: a drawing comes at the size it is shown, and one that is in its frame already grows with that.
    ...sizeSettings(walk, layer, n),
    { field: "drawing", want: digest(layer), now: () => drawnFrom(n, key), set: () => redraw(n, layer, key), says: "is new" },
    { field: "fills", want: [], now: () => shownOf(n.fills).map((p) => p.type), set: () => void (n.fills = []) },
    { field: "clipsContent", want: false, now: () => n.clipsContent, set: () => void (n.clipsContent = false) },
    tieable(walk, n, "opacity", layer.fields.opacity, 1, (v) => void (n.opacity = v ?? 1)),
  ];
}

/** A drawing's own lines and fills. A piece the code leaves unpainted stays so. */
function lineSettings(walk: Walk, layer: Layer, v: VectorNode): Setting[] {
  const settings: Setting[] = [];
  if (painted(layer)) return settings;
  if ((v.fills as readonly Paint[]).length) settings.push(paintSetting(walk, v, "fills", layer.fills ?? []));
  if (v.strokes.length) settings.push(paintSetting(walk, v, "strokes", layer.strokes ?? []), lineWidth(walk, layer, v));
  return settings;
}

/**
 * An underline, how far below and how thick it is, as a text style or a text has them. Figma's types leave the last two out
 * of a style, which has them all the same, and of a line through the words, which has neither.
 */
export function underlineSettings(n: TextNode | TextStyle, fields: Fields, own: Fields = fields): Setting[] {
  const t = n as TextNode;
  const line = (fields.textDecoration?.value ?? "NONE") as TextDecoration;
  const settings: Setting[] = [{ field: "textDecoration", want: line, why: reason(own.textDecoration), now: () => single(t.textDecoration), set: () => void (t.textDecoration = line) }];
  if (line !== "UNDERLINE") return settings;
  for (const [field, f] of [["underlineDistance", "textDecorationOffset"], ["underlineThickness", "textDecorationThickness"]] as const) {
    const value = fields[f] && Number(fields[f].value);
    settings.push({
      field,
      want: value ?? "Figma's own",
      why: reason(own[f]),
      now: () => {
        const has = t[f];
        if (typeof has === "symbol") return single(has);
        return !has || has.unit === "AUTO" ? "Figma's own" : has.unit === "PIXELS" ? has.value : `${has.value}%`;
      },
      set: () => void (t[f] = value === undefined ? { unit: "AUTO" } : { unit: "PIXELS", value }),
    });
  }
  return settings;
}

function textSettings(walk: Walk, layer: Layer, n: TextNode): Setting[] {
  const { fields } = layer;
  const settings: Setting[] = [];
  if (layer.style) {
    const style = layer.style;
    settings.push({ field: "textStyle", want: { tie: style }, now: () => ({ tie: walk.keys.get(String(n.textStyleId)) ?? "none of the kit's" }), set: () => n.setTextStyleIdAsync(walk.styles.get(style)!.id) });
  }
  if (layer.prop === undefined) settings.push({ field: "characters", want: layer.words ?? "", now: () => n.characters, set: () => void (n.characters = layer.words ?? "") });
  settings.push(paintSetting(walk, n, "fills", layer.fills ?? []), tieable(walk, n, "opacity", fields.opacity, 1, (v) => void (n.opacity = v ?? 1)));
  if (!layer.style) settings.push(fontSetting(walk, fields, n));
  if (fields.fontSize) settings.push({ field: "fontSize", want: fields.fontSize.value, now: () => single(n.fontSize), set: () => void (n.fontSize = Number(fields.fontSize.value)) });
  const styled = walk.kit.textStyles.find((s) => s.key === layer.style)?.fields;
  const its = layer.style && !fields.textDecoration ? walk.styles.get(layer.style) : undefined;
  const styles = its ? underlineSettings(its, styled as Fields) : [];
  // Words with no line of their own are right when they show their style's, which is put right there, and said there. A
  // style still to be given brings its own.
  const underline = underlineSettings(n, { ...styled, ...fields } as Fields, fields).map((s, i): Setting => (its ? { ...s, now: () => (n.textStyleId !== its.id || same(s.now() as Held, styles[i].now() as Held) ? s.want : s.now()) } : s));
  // Figma keeps the underline of words that come from a property with the property, so it is put right there.
  settings.push(...(layer.prop === undefined ? underline : underline.map((s) => ({ ...s, set: () => void walk.underlined.add(n.id) }))));
  // Their room first: Figma stops cutting words short when it is told how they take it.
  settings.push(...roomSettings(walk, fields, n));
  const cut = fields.textTruncation ? "ENDING" : "DISABLED";
  const lines = fields.textTruncation ? Number(fields.maxLines?.value ?? 1) : null;
  const short: Setting[] = [
    { field: "textTruncation", want: cut, why: reason(fields.textTruncation), now: () => n.textTruncation, set: () => void (n.textTruncation = cut) },
    { field: "maxLines", want: lines, now: () => n.maxLines, set: () => void (n.maxLines = lines) },
  ];
  // Only a text that is cut short has a number of lines.
  return [...settings, ...(lines ? short : short.reverse())];
}

/** The kit's text style with the boldest font. */
export const boldest = ({ textStyles }: Kit) => textStyles.reduce((a, b) => (Number(b.fields.fontWeight.value) > Number(a.fields.fontWeight.value) ? b : a));

/** Words in no text style are the page's own headings, in the kit's boldest font. It changes with that style, which is said there. */
function fontSetting(walk: Walk, { fontFamily, fontWeight }: Fields, n: TextNode): Setting {
  const { font } = walk.font(String(fontFamily.value), Number(fontWeight.value));
  return {
    field: "fontName",
    want: calledFont(font),
    goes: { key: boldest(walk.kit).key, label: "The page's headings" },
    now: () => (typeof n.fontName === "symbol" ? single(n.fontName) : calledFont(n.fontName)),
    set: () => void (n.fontName = font),
  };
}

/** The room words have: as wide as they are, or a width, given or the row's, where they break into lines. */
function roomSettings(walk: Walk, fields: Fields, n: TextNode): Setting[] {
  const fill = fields.layoutSizingHorizontal?.value === "FILL";
  const breaks = fill || Boolean(fields.width) || spans(fields);
  const how = breaks ? "HEIGHT" : "WIDTH_AND_HEIGHT";
  const side = String(fields.textAlignHorizontal?.value ?? "LEFT") as TextNode["textAlignHorizontal"];
  const settings: Setting[] = [
    { field: "textAlignHorizontal", want: side, now: () => n.textAlignHorizontal, set: () => void (n.textAlignHorizontal = side) },
    { field: "textAutoResize", want: how, now: () => n.textAutoResize, set: () => void (n.textAutoResize = how) },
  ];
  // Resizing fixes both sizes; the words then make the height again.
  if (fields.width) {
    const width = tieable(walk, n, "width", fields.width, null, (v) => n.resize(v!, n.height));
    settings.unshift({ ...width, set: () => {
      if (n.layoutSizingHorizontal === "FILL") n.layoutSizingHorizontal = "FIXED";
      width.set();
    } });
  }
  if (fill) settings.push({ field: "layoutSizingHorizontal", want: "FILL", now: () => n.layoutSizingHorizontal, set: () => void (n.layoutSizingHorizontal = "FILL") });
  return settings;
}

/** A copy's properties. Figma can't say them for one that someone swapped for a part of their own with two looks alike. */
function propertiesOf(n: InstanceNode): InstanceNode["componentProperties"] {
  try {
    return n.componentProperties;
  } catch {
    return {};
  }
}

/** The properties of the part a copy is of. */
const propsOf = (walk: Walk, layer: Layer) => walk.kit.components.find((c) => c.key === layer.of)?.props ?? [];
function copySettings(walk: Walk, layer: Layer, n: InstanceNode): Setting[] {
  const want = `${layer.of}/${lookName(layer.look!)}`;
  const set = walk.tops.get(layer.of!) as ComponentSetNode | undefined;
  const before = had(n);
  const id = (name: string) => (set && propertyOf(walk, set, name)) ?? "";
  const field = (name: string) => `property ${numberIn(id(name))}`;
  // Words the kit leaves out are the part's own, and follow it.
  const sets = { ...Object.fromEntries(propsOf(walk, layer).flatMap((p) => (p.kind === "TEXT" ? [[p.name, p.default!]] : []))), ...layer.set };
  const follows = (name: string, is: unknown) => layer.set?.[name] === undefined && is === set?.componentPropertyDefinitions[id(name)]?.defaultValue;
  // What someone typed in a copy whose part they deleted is under the old part's property, by the same name. In the
  // examples it is theirs and stays; elsewhere it is said, as the code's words go over it.
  const theirs = keyOf(n).startsWith("example/");
  const typed = Object.keys(sets).flatMap((name) => {
    const [old, is] = Object.entries(propertiesOf(n)).find(([p]) => p !== id(name) && p.split("#")[0] === name) ?? [];
    const was = `property ${numberIn(old ?? "")}`;
    return old && was in before && is!.value !== before[was] ? [{ name, field: was, was: before[was] as string, is: is!.value as string }] : [];
  });
  const across = () => (layer.fields.layoutSizingHorizontal ? "FILL" : lookFor(walk, layer.of!, layer.look!)?.layoutSizingHorizontal ?? n.layoutSizingHorizontal);
  const sized = layer.place !== "own" && ["layoutSizingHorizontal", "distance from the right"].some((f) => f in before);
  return [
    {
      field: "look",
      want,
      now: async () => {
        const main = await n.getMainComponentAsync();
        if (!main || main.id === lookFor(walk, layer.of!, layer.look!)?.id) return main && want;
        return keyOf(main) === want ? "one that was deleted" : keyOf(main) || "a part the code doesn't have";
      },
      set: () => n.swapComponent(original(walk, layer.of!, layer.look!)),
    },
    ...(layer.fields.layoutSizingHorizontal || sized ? [{ field: "layoutSizingHorizontal", want: across(), now: () => n.layoutSizingHorizontal, set: () => {
      if (across() === "FIXED") wide(n as unknown as Shaped, original(walk, layer.of!, layer.look!).width);
      n.layoutSizingHorizontal = across();
    } }] : []),
    ...(theirs ? [] : typed).map((t): Setting => ({ field: t.field, called: t.name, want: t.was, now: () => t.is, set: () => {} })),
    ...Object.entries(sets).map(([name, words]): Setting => ({
      field: field(name),
      called: name,
      want: words,
      // In the examples a person may type their own. When their property was deleted that went with it: another has another number.
      theirs,
      // A copy whose look or property was deleted has none to read. That is said there, and the words come back with it.
      // A new one is given its words even where its part starts with the same: it keeps them when that changes.
      now: () => {
        const is = propertiesOf(n)[id(name)]?.value as string | undefined;
        const anew = [n.id, id(name)].some((it) => walk.made.has(it));
        if (follows(name, is)) return anew && theirs && typed.some((t) => t.name === name) ? null : words;
        return anew ? null : is ?? words;
      },
      set: () => n.setProperties({ [id(name)]: (theirs && typed.find((t) => t.name === name)?.is) || words }),
    })),
  ];
}
