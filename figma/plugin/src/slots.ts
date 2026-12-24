// Slots: the places in a part that take anything. Each is one property of its part, shared by all its looks, and is
// found by that property: Figma names a slot's layer after it, and a person may rename both.
import type { Component } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, keyOf, note } from "./keys.ts";
import { settle, type Setting, type Walk } from "./settle.ts";

type Owner = ComponentNode | ComponentSetNode;

/** A part's property by the name the kit gives it, whatever the person has renamed it to: Figma keeps its number. */
export function propertyOf(owner: Owner, name: string): string | null {
  const number = note(owner, `property/${name}`);
  return (number && Object.keys(owner.componentPropertyDefinitions).find((p) => p.split("#")[1] === number)) || null;
}

/** Figma's types leave a slot's own reference out. */
type Reference = { slotContentId?: string };
const propertyOn = (slot: SlotNode) => (slot.componentPropertyReferences as Reference | null)?.slotContentId ?? null;
const slotsIn = (node: SceneNode & ChildrenMixin) => node.findAll((n) => n.type === "SLOT") as SlotNode[];

/** What a slot's property is on: the set of its part's looks. The slot may stand in a box of its look. */
function ownerOf(slot: SlotNode): Owner {
  let look = slot.parent!;
  while (look.type !== "COMPONENT") look = look.parent!;
  return look.parent?.type === "COMPONENT_SET" ? look.parent : look;
}

/** Whether a slot has lost its property. Figma gives it one only when it is made. */
export const isBare = (slot: SlotNode) => !propertyOn(slot);

/** Makes a look's slot the part's own by this name: the first look's names the property, the others share it. */
function claim(walk: Walk, owner: Owner, slot: SlotNode, name: string) {
  const own = propertyOn(slot);
  const shared = propertyOf(owner, name);
  if (!shared) {
    if (!own) throw new Error(`The slot ${name} has no property. Take the slot out and draw again.`);
    // It has the name of its layer already, and Figma refuses to give a slot the name it has.
    const named = own.startsWith(`${name}#`) ? own : owner.editComponentProperty(own, { name });
    keep(owner, `property/${name}`, named.split("#")[1]);
    walk.made.add(named);
    return;
  }
  slot.componentPropertyReferences = { ...slot.componentPropertyReferences, slotContentId: shared } as SlotNode["componentPropertyReferences"];
  // The property Figma gave the new slot is left with nothing.
  if (own && own !== shared && !slotsIn(owner).some((s) => propertyOn(s) === own)) owner.deleteComponentProperty(own);
}

/** The property a slot is under, as one more of its settings. */
export function slotSetting(walk: Walk, slot: SlotNode, name: string): Setting {
  const owner = ownerOf(slot);
  return {
    field: "property",
    want: name,
    now: () => {
      const [on, shared] = [propertyOn(slot), propertyOf(owner, name)];
      // One deleted from the whole part is said there.
      return on === shared ? name : on;
    },
    set: () => claim(walk, owner, slot, name),
  };
}

/** A copy's slot, by the property it has on the part that was copied. */
export function slotIn(copy: InstanceNode, owner: Owner, name: string): SlotNode | null {
  const property = propertyOf(owner, name);
  return (property && slotsIn(copy).find((s) => propertyOn(s) === property)) || null;
}

/**
 * What a copy's slot starts with: what its part has in it. That goes, and the kit's own is drawn there. What a person
 * added stays. In a copy, or a slot, that was just made, all of it is the part's.
 */
export const isStart = (walk: Walk, of: string, n: SceneNode) => keyOf(n).startsWith(`${of}/`) && !walk.looks.has(keyOf(n)) && keyOf(n).includes("/", of.length + 1);
export function start(walk: Walk, slot: SlotNode, name: string, of: string, made: boolean): Setting {
  const all = made || walk.made.has(propertyOn(slot) ?? "");
  const first = () => slot.children.filter((n) => all || isStart(walk, of, n));
  return {
    field: `what ${name} starts with`,
    want: [],
    now: () => first().map((n) => n.name),
    // Read again after each: a slot in a copy is drawn anew when it first changes.
    set: () => {
      for (let n; (n = first()[0]); ) n.remove();
    },
  };
}

/** Whether what a copy holds has something a person put there. */
export const filledByHand = (walk: Walk, copy: InstanceNode) => slotsIn(copy).some((s) => s.children.some((n) => !keyOf(n) || walk.looks.has(keyOf(n))));

/** The key of every part in the file, a person's too. The pages are loaded by now. */
const partsHere = () => figma.root.children.flatMap((p) => p.findAllWithCriteria({ types: ["COMPONENT_SET", "COMPONENT"] }).map((n) => n.key));

/** Which parts Figma offers first for each slot. All parts have to be there, so it comes after them. */
export async function offers(walk: Walk, c: Component) {
  const set = walk.tops.get(c.key) as ComponentSetNode | undefined;
  if (!set) return;
  const fresh = walk.changes.some((ch) => ch.key === c.key && ch.what === "make");
  for (const p of c.props) {
    const id = p.kind === "SLOT" ? propertyOf(set, p.name) : null;
    if (!id) continue;
    const sets = new Map((p.offers ?? []).flatMap((o) => {
      const part = walk.tops.get(o) as ComponentSetNode | undefined;
      return part ? [[part.key, o] as const] : [];
    }));
    const now = () => (set.componentPropertyDefinitions[id].preferredValues ?? []).map((v) => sets.get(v.key) ?? "another part");
    // In a copied or imported file every part has a new key, and the slots still hold the old ones.
    const offered = (set.componentPropertyDefinitions[id].preferredValues ?? []).map((v) => v.key);
    const copied = offered.length > 0 && !partsHere().some((k) => offered.includes(k));
    await settle(walk, set, `${c.name}: ${p.name}`, c.key, [
      {
        field: `what ${p.name} offers`,
        ...(copied ? { figmas: true, says: "points at parts that aren't in this file, as in a copied one" } : {}),
        want: p.offers ?? [],
        now,
        set: () => void set.editComponentProperty(id, { preferredValues: [...sets.keys()].map((key) => ({ type: "COMPONENT_SET" as const, key })) }),
      },
    ], fresh);
  }
}
