// A part's properties: its words and its slots. Each is found by the number Figma gives it, which it keeps when a person
// calls it something else, and when the code does. What copies hold is noted under that number too.
import { keyOf, note } from "./keys.ts";
import type { Walk } from "./settle.ts";

export type Owner = ComponentNode | ComponentSetNode;

/** The number in a property's id: "1152:0" of "Words#1152:0". */
export const numberIn = (id: string) => id.split("#")[1];

/** The property the part has by a name of the kit's, whatever kind it is of. */
export function anyPropertyOf(walk: Walk, owner: Owner, name: string): string | null {
  const number = note(owner, `property/${name}`) || walk.called.get(`${keyOf(owner)}/${name}`);
  return (number && Object.keys(owner.componentPropertyDefinitions).find((p) => numberIn(p) === number)) || null;
}

/** A part's property by the name the kit gives it. What was words, and is a slot in the code now, is another one. */
export function propertyOf(walk: Walk, owner: Owner, name: string): string | null {
  const id = anyPropertyOf(walk, owner, name);
  const kind = walk.kit.components.find((c) => c.key === keyOf(owner))?.props.find((p) => p.name === name)?.kind;
  return id && kind && owner.componentPropertyDefinitions[id].type !== kind ? null : id;
}

/** The property a text or a slot is reached by. Figma's types leave a slot's out. */
export const reaches = (n: TextNode | SlotNode): string | null => {
  const by = n.componentPropertyReferences as { characters?: string; slotContentId?: string } | null;
  return (n.type === "SLOT" ? by?.slotContentId : by?.characters) ?? null;
};
