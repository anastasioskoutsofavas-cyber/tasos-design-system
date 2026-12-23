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

/** Makes a look's slot the part's own by this name: the first look's names the property, the others share it. */
function claim(owner: Owner, slot: SlotNode, name: string) {
  const own = propertyOn(slot);
  const shared = propertyOf(owner, name);
  if (!shared) {
    if (!own) throw new Error(`The slot ${name} has no property. Take the slot out and draw again.`);
    // It has the name of its layer already, and Figma refuses to give a slot the name it has.
    const named = own.startsWith(`${name}#`) ? own : owner.editComponentProperty(own, { name });
    keep(owner, `property/${name}`, named.split("#")[1]);
    return;
  }
  slot.componentPropertyReferences = { ...slot.componentPropertyReferences, slotContentId: shared } as SlotNode["componentPropertyReferences"];
  // The property Figma gave the new slot is left with nothing.
  if (own && own !== shared && !slotsIn(owner).some((s) => propertyOn(s) === own)) owner.deleteComponentProperty(own);
}

/** The property a slot is under, as one more of its settings. */
export function slotSetting(slot: SlotNode, name: string): Setting {
  const look = slot.parent as ComponentNode;
  const owner = look.parent?.type === "COMPONENT_SET" ? look.parent : look;
  return {
    field: "property",
    want: name,
    now: () => {
      const on = propertyOn(slot);
      return on && on === propertyOf(owner, name) ? name : on;
    },
    set: () => claim(owner, slot, name),
  };
}

/** A copy's slot, by the property it has on the part that was copied. */
export function slotIn(copy: InstanceNode, owner: Owner, name: string): SlotNode | null {
  const property = propertyOf(owner, name);
  return (property && slotsIn(copy).find((s) => propertyOn(s) === property)) || null;
}

/**
 * What a copy's slot holds that the kit doesn't put there: at first what its part has in it, later what a person added.
 * Those go. What is missing is drawn afterwards, each in its place, so the ones that stay have to be in order.
 */
export function strangers(slot: SlotNode, name: string, wanted: string[]): Setting {
  const others = () => slot.children.filter((n) => !wanted.includes(keyOf(n)));
  const ordered = () => {
    const at = slot.children.map((n) => wanted.indexOf(keyOf(n))).filter((i) => i >= 0);
    return at.every((i, k) => !k || i > at[k - 1]);
  };
  return {
    field: `what else ${name} holds`,
    want: [],
    now: () => [...others().map((n) => n.name), ...(ordered() ? [] : ["another order"])],
    set: () => {
      const all = !ordered();
      // Read again after each: a slot in a copy is drawn anew when it first changes.
      for (let n; (n = slot.children.find((c) => all || !wanted.includes(keyOf(c)))); ) n.remove();
    },
  };
}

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
    await settle(walk, set, `${c.name}: ${p.name}`, c.key, [
      {
        field: `what ${p.name} offers`,
        want: p.offers ?? [],
        now: () => (set.componentPropertyDefinitions[id].preferredValues ?? []).map((v) => sets.get(v.key) ?? "another part"),
        set: () => void set.editComponentProperty(id, { preferredValues: [...sets.keys()].map((key) => ({ type: "COMPONENT_SET" as const, key })) }),
      },
    ], fresh);
  }
}
