// The kit's tokens as Figma variables. They are all made first and given their values after, so that a link finds the
// variable it names whatever their order.
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { byKey, keep, keyOf, mark, note } from "./keys.ts";
import { asKept, gone, learn, settle, type Held, type Setting, type Walk } from "./settle.ts";

type Token = Kit["variables"][number];
const COLLECTIONS = ["Colour light", "Colour dark", "Size and type"] as const;

const KINDS = { FLOAT: "a number", STRING: "words", COLOR: "a colour", BOOLEAN: "a true or false" };

/** The file's variables, by key. */
export async function readVariables(walk: Walk) {
  for (const [key, v] of byKey(await figma.variables.getLocalVariablesAsync())) {
    walk.variables.set(key, v);
    walk.keys.set(v.id, key);
  }
}

export async function drawVariables(walk: Walk) {
  const collections = byKey(await figma.variables.getLocalVariableCollectionsAsync());
  const fresh = new Set<string>();
  const again = await clearNames(walk);
  for (const name of COLLECTIONS) {
    const tokens = walk.kit.variables.filter((v) => v.collection === name);
    let collection = collections.get(name);
    if (!collection && walk.write && tokens.length) {
      collection = figma.variables.createVariableCollection(name);
      mark(collection, name);
      collection.renameMode(collection.modes[0].modeId, "Value");
    }
    // Here too, for a file whose page someone deletes.
    if (collection && walk.write && !note(collection, "project")) keep(collection, "project", walk.kit.project);
    for (const t of tokens) {
      if (walk.variables.has(t.key)) continue;
      if (!again.kinds.has(t.key)) walk.changes.push({ key: t.key, what: "make", says: `${t.name} in ${name}` });
      if (!walk.write || !collection) continue;
      const v = figma.variables.createVariable(again.nameOf(t), collection, t.type);
      mark(v, t.key);
      walk.variables.set(t.key, v);
      walk.keys.set(v.id, t.key);
      fresh.add(t.key);
    }
  }
  for (const t of walk.kit.variables) {
    const v = walk.variables.get(t.key);
    if (v) await settle(walk, v, `${t.name} in ${t.collection}`, t.key, settingsOf(walk, t, v, again.nameOf(t)), fresh.has(t.key));
  }
  const known = new Set(walk.kit.variables.map((t) => t.key));
  for (const [key, v] of walk.variables) {
    if (!known.has(key)) gone(walk, key, `${v.name} in ${COLLECTIONS.find((c) => key.startsWith(`${c}/`)) ?? "the variables"}`);
  }
}

/**
 * Figma lets no two variables of a collection share a name, and none change its kind. So before any is made: one whose
 * kind changed steps aside, and the names that change all change at once, since two may change places. A name that a
 * person's variable has, or one the code no longer has, gets a "-" after it.
 */
async function clearNames(walk: Walk) {
  const kinds = new Set<string>();
  const theirs = new Map<string, Set<string>>();
  const tokens = new Map(walk.kit.variables.map((t) => [t.key, t]));
  const groups = new Map((await figma.variables.getLocalVariableCollectionsAsync()).map((c) => [c.id, keyOf(c)]));
  const all = await figma.variables.getLocalVariablesAsync();
  const take = (v: Variable, name = v.name) => {
    const group = groups.get(v.variableCollectionId) ?? "";
    theirs.set(group, (theirs.get(group) ?? new Set()).add(name));
  };
  const free = (group: string, name: string) => {
    while (theirs.get(group)?.has(name)) name += "-";
    return name;
  };
  const kept: [Variable, Token][] = [];
  const aside: Variable[] = [];
  for (const v of all) {
    const t = walk.variables.get(keyOf(v))?.id === v.id ? tokens.get(keyOf(v)) : undefined;
    const last = note(v, "last");
    if (!t) take(v);
    else if (v.resolvedType !== t.type) aside.push(v);
    // A name a person gave is theirs, and stays.
    else if (last && (JSON.parse(last).name ?? v.name) !== v.name && v.name !== t.name) take(v);
    else kept.push([v, t]);
  }
  for (const v of aside) {
    const t = tokens.get(keyOf(v))!;
    walk.changes.push({ key: t.key, what: "change", says: `${t.name} in ${t.collection} is now ${KINDS[t.type]}. The old one stays as "${v.name} (was ${KINDS[v.resolvedType as Token["type"]]})" until you delete it` });
    walk.unexplained.push({ layer: `${t.name} in ${t.collection}`, field: "kind", value: KINDS[v.resolvedType as Token["type"]], reason: `the code has ${KINDS[t.type]}` });
    kinds.add(t.key);
    walk.variables.delete(t.key);
    walk.keys.delete(v.id);
    if (!walk.write) continue;
    v.name = free(t.collection, `${v.name} (was ${KINDS[v.resolvedType as Token["type"]]})`);
    keep(v, "key", "");
    take(v);
  }
  const nameOf = (t: Token) => free(t.collection, t.name);
  const moving = kept.filter(([v, t]) => v.name !== nameOf(t));
  for (const [v, t] of moving) walk.changes.push({ key: t.key, what: "change", says: `${t.name} in ${t.collection}: name goes from ${v.name} to ${nameOf(t)}` });
  if (walk.write) {
    // With nothing in between, so that a stop never leaves one halfway.
    moving.forEach(([v], i) => void (v.name = `moving ${i} ${v.id.replace(/\W/g, " ")}`));
    for (const [v, t] of moving) {
      v.name = nameOf(t);
      learn(v, "name", v.name);
    }
  }
  return { kinds, nameOf };
}

function settingsOf(walk: Walk, t: Token, v: Variable, name: string): Setting[] {
  const mode = Object.keys(v.valuesByMode)[0];
  const link = typeof t.value === "object" && "link" in t.value ? t.value.link : null;
  const css = t.css ? `var(${t.css})` : "";
  const about = asKept([t.about, `In code: ${t.code}`].filter(Boolean).join("\n"));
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
    { field: "description", want: about, now: () => v.description, set: () => void (v.description = about), says: "is new", aside: true },
    { field: "nameInCode", aside: true, want: css, now: () => v.codeSyntax.WEB ?? "", set: () => (css ? v.setVariableCodeSyntax("WEB", css) : v.removeVariableCodeSyntax("WEB")) },
  ];
  // It says which group a token is in, so it can change with its neighbours. A person's own name for it stays.
  settings.push({ field: "name", aside: true, want: name, theirs: true, now: () => v.name, set: () => void (v.name = name) });
  // Figma offers a true or false everywhere, and nothing else can be asked of it.
  if (t.type !== "BOOLEAN") {
    const places = [...t.scopes].sort().join(", ");
    settings.push({ field: "places", aside: true, want: places, now: () => [...v.scopes].sort().join(", "), set: () => void (v.scopes = t.scopes as VariableScope[]), says: "is offered in other places" });
  }
  return settings;
}
