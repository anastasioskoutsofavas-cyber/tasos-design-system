// What the plugin writes on the things it draws, so that it finds them again whatever they are renamed to: a key, and
// the values it last gave them. The data is shared, not private to the plugin's id, which may change when it is published.
const SPACE = "tasos_ds";

export interface Thing {
  readonly id: string;
  getSharedPluginData(space: string, key: string): string;
  getSharedPluginDataKeys(space: string): string[];
  setSharedPluginData(space: string, key: string, value: string): void;
}

export const keyOf = (thing: Thing): string => thing.getSharedPluginData(SPACE, "key");

/**
 * A token's row in the Foundations, one for both themes of a colour. It has the token's key, not one made of where it
 * stands: a token's name, and the group that puts it in, can change.
 */
export const rowKey = (token: string) => `foundations/row/${token.replace(/^Colour dark\//, "Colour light/").replace(/\//g, "|")}`;
export const isRow = (key: string) => /^foundations\/row\/[^/]+$/.test(key);

/** Names a new thing, and notes which it is. A copy starts with its original's data, so what was last drawn, and where, starts again too. */
export function mark(thing: Thing, key: string) {
  thing.setSharedPluginData(SPACE, "key", key);
  thing.setSharedPluginData(SPACE, "id", thing.id);
  thing.setSharedPluginData(SPACE, "last", "");
  thing.setSharedPluginData(SPACE, "at", UNPLACED);
}
/** Where a thing stands that has not been put anywhere yet. In words, for a copy may read its original's place in an empty note. */
export const UNPLACED = "nowhere yet";

/** A value kept on a thing, beside its key. */
export const note = (thing: Thing, name: string): string => thing.getSharedPluginData(SPACE, name);
export const keep = (thing: Thing, name: string, value: string) => thing.setSharedPluginData(SPACE, name, value);
/** What is kept on a thing under names that start like this: the rest of each name. */
export const noted = (thing: Thing, start: string): string[] => thing.getSharedPluginDataKeys(SPACE).flatMap((k) => (k.startsWith(start) ? k.slice(start.length) : []));

/** Whether a thing is the one its data was written on. A double that a person made has its original's, so it says another's id. */
export const isItself = (thing: Thing) => note(thing, "id") === thing.id;
/** Of several things with one key, the plugin's own. Where none is itself, as in what was pasted from another file, it is the first. */
export const own = <T extends Thing>(all: readonly T[]): T | undefined => all.find(isItself) ?? all[0];
/** Things by their key: of several with one, the plugin's own. */
export function byKey<T extends Thing>(all: readonly T[]): Map<string, T> {
  const found = new Map<string, T[]>();
  for (const t of all) if (keyOf(t)) found.set(keyOf(t), [...(found.get(keyOf(t)) ?? []), t]);
  return new Map([...found].map(([key, same]) => [key, own(same)!]));
}
