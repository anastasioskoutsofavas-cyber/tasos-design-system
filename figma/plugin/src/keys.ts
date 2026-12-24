// What the plugin writes on the things it draws, so that it finds them again whatever they are renamed to: a key, and
// the values it last gave them. The data is shared, not private to the plugin's id, which may change when it is published.
const SPACE = "tasos_ds";

export interface Thing {
  getSharedPluginData(space: string, key: string): string;
  setSharedPluginData(space: string, key: string, value: string): void;
}

export const keyOf = (thing: Thing): string => thing.getSharedPluginData(SPACE, "key");

/**
 * A token's row in the Foundations, one for both themes of a colour. It has the token's key, not one made of where it
 * stands: a token's name, and the group that puts it in, can change.
 */
export const rowKey = (token: string) => `foundations/row/${token.replace(/^Colour dark\//, "Colour light/").replace(/\//g, "|")}`;
export const isRow = (key: string) => /^foundations\/row\/[^/]+$/.test(key);

/** Names a new thing. A copy starts with its original's data, so what was last drawn starts again too. */
export function mark(thing: Thing, key: string) {
  thing.setSharedPluginData(SPACE, "key", key);
  thing.setSharedPluginData(SPACE, "last", "");
}

/** A value kept on a thing, beside its key. */
export const note = (thing: Thing, name: string): string => thing.getSharedPluginData(SPACE, name);
export const keep = (thing: Thing, name: string, value: string) => thing.setSharedPluginData(SPACE, name, value);
