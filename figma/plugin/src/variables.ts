// The kit's tokens as Figma variables. They are all made first and given their values after, so that a link finds the
// variable it names whatever their order.
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keyOf, mark } from "./keys.ts";
import { gone, settle, type Held, type Setting, type Walk } from "./settle.ts";

type Token = Kit["variables"][number];
const COLLECTIONS = ["Colour light", "Colour dark", "Size and type"] as const;

/** The file's variables, by key. */
export async function readVariables(walk: Walk) {
  for (const v of await figma.variables.getLocalVariablesAsync()) {
    const key = keyOf(v);
    if (!key || walk.variables.has(key)) continue;
    walk.variables.set(key, v);
    walk.keys.set(v.id, key);
  }
}

export async function drawVariables(walk: Walk) {
  const collections = new Map<string, VariableCollection>();
  for (const c of await figma.variables.getLocalVariableCollectionsAsync()) if (keyOf(c)) collections.set(keyOf(c), c);
  const fresh = new Set<string>();
  for (const name of COLLECTIONS) {
    const tokens = walk.kit.variables.filter((v) => v.collection === name);
    let collection = collections.get(name);
    if (!collection && walk.write && tokens.length) {
      collection = figma.variables.createVariableCollection(name);
      mark(collection, name);
      collection.renameMode(collection.modes[0].modeId, "Value");
    }
    for (const t of tokens) {
      if (walk.variables.has(t.key)) continue;
      walk.changes.push({ key: t.key, what: "make", says: `${t.name} in ${name}` });
      if (!walk.write || !collection) continue;
      const v = figma.variables.createVariable(t.name, collection, t.type);
      mark(v, t.key);
      walk.variables.set(t.key, v);
      walk.keys.set(v.id, t.key);
      fresh.add(t.key);
    }
  }
  for (const t of walk.kit.variables) {
    const v = walk.variables.get(t.key);
    if (v) await settle(walk, v, `${t.name} in ${t.collection}`, t.key, settingsOf(walk, t, v), fresh.has(t.key));
  }
  const known = new Set(walk.kit.variables.map((t) => t.key));
  for (const [key, v] of walk.variables) {
    if (!known.has(key)) gone(walk, key, `${v.name} in ${COLLECTIONS.find((c) => key.startsWith(`${c}/`)) ?? "the variables"}`);
  }
}

function settingsOf(walk: Walk, t: Token, v: Variable): Setting[] {
  const mode = Object.keys(v.valuesByMode)[0];
  const link = typeof t.value === "object" && "link" in t.value ? t.value.link : null;
  const css = t.css ? `var(${t.css})` : "";
  const about = [t.about, `In code: ${t.code}`].filter(Boolean).join("\n");
  const settings: Setting[] = [
    {
      field: "",
      want: link ? { tie: link } : (t.value as Held),
      now: () => {
        const now = v.valuesByMode[mode];
        if (typeof now !== "object") return now;
        if ("id" in now) return { tie: walk.keys.get(now.id) ?? "a variable that isn't the kit's" };
        if (!("r" in now)) return "something else";
        return { r: now.r, g: now.g, b: now.b, a: "a" in now ? now.a : 1 };
      },
      set: () => v.setValueForMode(mode, link ? figma.variables.createVariableAlias(walk.variables.get(link)!) : (t.value as VariableValue)),
    },
    { field: "description", want: about, now: () => v.description, set: () => void (v.description = about), says: "is new" },
    { field: "nameInCode", want: css, now: () => v.codeSyntax.WEB ?? "", set: () => (css ? v.setVariableCodeSyntax("WEB", css) : v.removeVariableCodeSyntax("WEB")) },
  ];
  // It says which group a token is in, so it can change with its neighbours. A person's own name for it stays.
  settings.push({ field: "name", want: t.name, theirs: true, now: () => v.name, set: () => void (v.name = t.name) });
  // A true or false has no places it is offered in.
  if (t.type !== "BOOLEAN") {
    const places = [...t.scopes].sort().join(", ");
    settings.push({ field: "places", want: places, now: () => [...v.scopes].sort().join(", "), set: () => void (v.scopes = t.scopes as VariableScope[]), says: "is offered in other places" });
  }
  return settings;
}
