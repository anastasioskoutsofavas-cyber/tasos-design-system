// The page: five sections, each part on a light and a dark ground with its looks named, every variable shown, and the
// parts in use. Where each thing stands is in layout.ts.
import { heldIn, insideOut, lookName, standsOn, type Component, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { isItself, isRow, keep, keyOf, mark, note, noted, rowKey } from "./keys.ts";
import { boldest, drawLayer, mine, plainly, tiedTo, type Keyed } from "./layers.ts";
import { APART, arrange, forget, given, placeGroups, SECTIONS, takeTo, THEMES } from "./layout.ts";
import { lookIn, nameOf, strayLook } from "./looks.ts";
import { shownOf } from "./paint.ts";
import { anyPropertyOf, numberIn, propertyOf, reaches } from "./properties.ts";
import { asKept, gone, had, learn, settle, type Walk } from "./settle.ts";
import { offers } from "./slots.ts";

const paperOf = (walk: Walk, theme: string) => tiedTo(standsOn(walk.kit, theme).paper);
const inkOf = (walk: Walk, theme: string) => tiedTo(standsOn(walk.kit, theme).ink);

/**
 * Everything the plugin put in the file, by key, on whichever page a person has moved it to; its own page comes first. It
 * looks inside sections and frames, not inside parts or copies.
 */
export async function readPage(walk: Walk) {
  if (!walk.page) return;
  const parts = new Map(walk.kit.components.map((c) => [c.key, c.name]));
  // A copy starts with its original's key, and keeps it when it is taken apart, so the key alone doesn't say what is ours.
  const isIt = (key: string, n: SceneNode) => {
    const type = key.startsWith("section/") ? "SECTION" : key.startsWith("example/") ? "INSTANCE" : parts.has(key) ? "COMPONENT_SET" : walk.looks.has(key) ? "COMPONENT" : null;
    return type ? n.type === type : n.type !== "INSTANCE";
  };
  const found = new Map<string, SceneNode[]>();
  const look = (nodes: readonly SceneNode[]) => {
    for (const n of nodes) {
      const key = keyOf(n);
      if (key && isIt(key, n)) found.set(key, [...(found.get(key) ?? []), n]);
      if (n.type === "SECTION" || n.type === "FRAME" || n.type === "GROUP") look(n.children);
    }
  };
  for (const p of [walk.page, ...figma.root.children.filter((p) => p !== walk.page && p.id !== walk.page!.id)]) {
    await p.loadAsync();
    look(p.children);
  }
  // In what was pasted from another file nothing is itself, and the first is ours. Elsewhere a double whose original was
  // deleted takes its place only while it is what that was: a part under its name, an example in its section.
  const pasted = ![...found.values()].flat().some(isItself);
  const still = (key: string, n: SceneNode) => (parts.has(key) ? n.name === parts.get(key) : !key.startsWith("example/") || n.parent?.type === "SECTION");
  for (const [key, all] of found) {
    const it = all.find(isItself) ?? all.find((n) => pasted || still(key, n));
    if (it) walk.tops.set(key, it);
    if (parts.has(key)) for (const n of all) if (n !== it) walk.unexplained.push({ layer: `A second ${parts.get(key)}`, field: "layer", value: "there", reason: "the code has one" });
  }
}

export async function drawSections(walk: Walk) {
  for (const name of SECTIONS) {
    const key = `section/${name}`;
    let s = walk.tops.get(key) as SectionNode | undefined;
    const fresh = !s;
    if (!s) {
      walk.changes.push({ key, what: "make", says: `The section ${name}` });
      if (!walk.write || !walk.page) continue;
      s = figma.createSection();
      mark(s, key);
      s.name = name;
      s.x = walk.page.children.reduce((right, n) => (n === s ? right : Math.max(right, n.x + n.width + APART)), 0);
      s.y = 0;
      walk.tops.set(key, s);
    }
    const section = s;
    const paper = paperOf(walk, "Light");
    await settle(walk, section, `The section ${name}`, key, [
      {
        field: "fills",
        want: [{ tie: paper.tie! }],
        now: () => shownOf(section.fills).map((p) => ({ tie: (p.type === "SOLID" && p.boundVariables?.color && walk.keys.get(p.boundVariables.color.id)) || "none of the kit's" })),
        set: () => void (section.fills = [figma.variables.setBoundVariableForPaint({ type: "SOLID", color: { r: 1, g: 1, b: 1 } }, "color", walk.variables.get(paper.tie!)!)]),
      },
    ], fresh);
  }
}

/** One thing on the page that isn't a part: a heading, a ground, a name, an example. */
async function top(walk: Walk, section: SectionNode | undefined, key: string, layer: Layer, label: string, quiet = false, behind = false) {
  const there = walk.tops.get(key) ?? null;
  // One that is there already isn't new, however new what it stands round.
  const node = await drawLayer(walk, there, layer, { parent: section as SectionNode, index: behind ? 0 : Infinity, key, label, quiet: quiet && !there, loose: true });
  if (node && !there) walk.tops.set(key, node);
  return { node, made: !there && node !== null };
}

/** The style a page's own words are in: the kit's nearest to a small one. They stay in it for as long as the kit has it. */
function smallStyle(walk: Walk): string {
  const kept = walk.page && note(walk.page, "words");
  if (kept && walk.kit.textStyles.some((s) => s.key === kept)) return kept;
  const plain = walk.kit.textStyles.filter((s) => !s.fields.textDecoration);
  const off = (s: Kit["textStyles"][number]) => Math.abs(Number(s.fields.fontSize.value) - 13);
  const { key } = (plain.length ? plain : walk.kit.textStyles).reduce((a, b) => (off(b) < off(a) ? b : a));
  if (walk.write && walk.page) keep(walk.page, "words", key);
  return key;
}
const words = (walk: Walk, name: string, said: string, theme = "Light"): Layer => ({ name, kind: "text", fields: {}, words: said, style: smallStyle(walk), fills: [inkOf(walk, theme)] });
/** Headings are in the kit's boldest. */
const heading = (walk: Walk, name: string, said: string, size = 28): Layer => {
  const { fontFamily, fontWeight } = boldest(walk.kit).fields;
  return { name, kind: "text", words: said, fills: [inkOf(walk, "Light")], fields: { fontFamily: plainly(fontFamily.value), fontWeight: plainly(fontWeight.value), fontSize: plainly(size) } };
};

/** The parts, those others are made of first. */
export async function drawParts(walk: Walk) {
  for (const c of insideOut(walk.kit.components).order) {
    walk.tell(`Drawing ${c.name}`);
    await drawPart(walk, c);
  }
  for (const c of walk.kit.components) await offers(walk, c);
}

async function drawPart(walk: Walk, c: Component) {
  const section = walk.tops.get(`section/${c.level}`) as SectionNode | undefined;
  let set = walk.tops.get(c.key) as ComponentSetNode | undefined;
  const fresh = !set;
  const missing = (layer: string) => walk.unexplained.push({ layer, field: "layer", value: "not there", reason: "the code has it" });
  if (fresh) {
    walk.changes.push({ key: c.key, what: "make", says: `${c.name}, in ${c.variants.length} looks` });
    missing(c.name);
  }
  if (set) renameProperties(walk, c, set);
  // A slot's property is all the looks', and each look's slot is made anew without it.
  for (const p of c.props) if (set && p.kind === "SLOT" && isLost(walk, set, p.name)) sayLost(walk, c, p.name);

  for (const v of c.variants) {
    const name = lookName(v.look);
    const key = `${c.key}/${name}`;
    let node = set && lookIn(walk, set, key);
    const called = nameOf(walk, c.key, v.look);
    const stray = node ? undefined : strayLook(walk, key, called);
    const made = !node && !stray;
    if (stray) {
      walk.changes.push({ key, what: "by hand", says: `${c.name}, ${name}: its place was changed by hand` });
      walk.unexplained.push({ layer: `${c.name}, ${name}`, field: "layer", value: "in another place", reason: `the code has it in ${c.name}` });
    } else if (made && !fresh) {
      walk.changes.push({ key, what: "make", says: `${c.name}, ${name}` });
      missing(`${c.name}, ${name}`);
    }
    if (!node && walk.write) {
      node = stray ?? figma.createComponent();
      if (stray) forget(stray);
      if (made) {
        mark(node, key);
        if (v.tree.kind !== "shape") node.layoutMode = "HORIZONTAL";
      }
      node.name = called;
      // Straight into its set, and the set straight into its section: a stop leaves no part outside one.
      if (set) set.appendChild(node);
      else {
        // The section may be on another page than the one that is open.
        section!.appendChild(node);
        set = figma.combineAsVariants([node], section!);
        mark(set, c.key);
        set.name = c.name;
        walk.tops.set(c.key, set);
      }
    }
    // In a plan, one that goes on under another key has its old one still, and so has all it holds.
    const it = node ?? stray;
    if (it) await drawLayer(walk, it, { ...v.tree, fields: v.tree.fields }, { parent: set ?? section!, index: 0, key: keyOf(it), label: `${c.name}, ${name}`, quiet: made });
  }
  if (set) {
    await properties(walk, c, set, fresh);
    await describe(walk, c, set, section, fresh);
  }
  await surroundings(walk, c, set, section, fresh);
  // One that is new gets its place at once, for a person who looks on.
  if (walk.write && set && !given(set)) arrange(walk, c, set);
}

/** Whether a property the part once had is gone from it: a person deleted it. */
const isLost = (walk: Walk, set: ComponentSetNode, name: string) => note(set, `property/${name}`) !== "" && !anyPropertyOf(walk, set, name);
function sayLost(walk: Walk, c: Component, name: string) {
  walk.changes.push({ key: `${c.key}/property/${name}`, what: "by hand", says: `${c.name}: its property ${name} was deleted by hand` });
  walk.unexplained.push({ layer: c.name, field: "property", value: "not there", reason: `the code has ${name}` });
}

/**
 * A property that the code calls something else is the same one: its layers are on it, and the kit no longer has the name
 * it was made under. So copies keep what they hold. One that a person gave a name of their own keeps that. Under the same
 * name words and a slot are two: neither can hold what the other does, so it is said, and the old one goes.
 */
function renameProperties(walk: Walk, c: Component, set: ComponentSetNode) {
  for (const p of c.props) {
    const other = propertyOf(walk, set, p.name) ? null : anyPropertyOf(walk, set, p.name);
    if (other) {
      const [is, was, goes] = p.kind === "SLOT" ? ["takes anything", "is words", "the words typed in copies go"] : ["is words", "takes anything", "what copies hold in it goes"];
      walk.changes.push({ key: `${c.key}/property/${p.name}`, what: "change", says: `${c.name}: its property ${p.name} ${is} now, and ${goes}` });
      walk.unexplained.push({ layer: c.name, field: "property", value: `${p.name} ${was}`, reason: `in the code it ${is}` });
      if (walk.write) {
        set.deleteComponentProperty(other);
        keep(set, `property/${p.name}`, "");
      }
    }
    if (note(set, `property/${p.name}`)) continue;
    const its = c.variants.flatMap((v) => {
      const look = lookIn(walk, set, `${c.key}/${lookName(v.look)}`);
      return look ? reached(v.tree, look, on(p.name), "").flatMap(({ node }) => reaches(node) ?? []) : [];
    });
    const old = noted(set, "property/").filter((name) => !c.props.some((o) => o.name === name));
    const was = old.find((name) => its.some((id) => numberIn(id) === note(set, `property/${name}`)));
    const id = was && propertyOf(walk, set, was);
    if (!id) continue;
    const theirs = !id.startsWith(`${was}#`);
    if (!theirs) {
      walk.changes.push({ key: `${c.key}/property/${p.name}`, what: "change", says: `${c.name}: its property ${was} is called ${p.name} now` });
      walk.unexplained.push({ layer: c.name, field: "property", value: was, reason: `the code calls it ${p.name}` });
    }
    if (!walk.write) {
      walk.called.set(`${c.key}/${p.name}`, numberIn(id));
      continue;
    }
    if (!theirs) set.editComponentProperty(id, { name: p.name });
    keep(set, `property/${p.name}`, numberIn(id));
    keep(set, `property/${was}`, "");
  }
}

/** The part's properties, and which layer each reaches in every look. `quiet` is for a part just made. */
async function properties(walk: Walk, c: Component, set: ComponentSetNode, quiet: boolean) {
  // Words that are a property no longer are taken off it: copies would go on showing what it holds.
  const numbers = new Map(noted(set, "property/").map((name) => [note(set, `property/${name}`), name]));
  for (const v of c.variants) {
    const look = lookIn(walk, set, `${c.key}/${lookName(v.look)}`);
    const fixed = look ? reached(v.tree, look, (l) => l.kind === "text" && l.prop === undefined, `${c.name}, ${lookName(v.look)}`) : [];
    for (const { layer, node, label } of fixed) {
      const text = node as TextNode;
      const was = () => numbers.get(numberIn(reaches(text) ?? "#")) ?? null;
      const name = was();
      await settle(walk, text, label, keyOf(text), [{
        field: "property",
        want: null,
        now: was,
        set: () => {
          const by = { ...text.componentPropertyReferences };
          delete by.characters;
          text.componentPropertyReferences = by;
          text.characters = layer.words ?? "";
        },
        and: "the words typed in copies go",
        ...(name && !c.props.some((p) => p.name === name) ? { goes: { key: `${c.key}/off/${name}`, label: c.name } } : {}),
      }], quiet || walk.made.has(text.id));
    }
  }
  for (const p of c.props) {
    if (p.kind !== "TEXT") continue;
    const first = p.default ?? "";
    let id = propertyOf(walk, set, p.name);
    const fresh = !id;
    if (!id) {
      if (isLost(walk, set, p.name)) sayLost(walk, c, p.name);
      else {
        if (!quiet) walk.changes.push({ key: `${c.key}/property/${p.name}`, what: "make", says: `${c.name}: a property for its words, ${p.name}` });
        walk.unexplained.push({ layer: c.name, field: "property", value: "not there", reason: `the code has ${p.name}` });
      }
      if (!walk.write) continue;
      id = set.addComponentProperty(p.name, "TEXT", first);
      keep(set, `property/${p.name}`, numberIn(id));
      walk.made.add(id);
    }
    const property = id;
    const reach = c.variants.flatMap((v) => {
      const look = lookIn(walk, set, `${c.key}/${lookName(v.look)}`);
      return look ? (reached(v.tree, look, on(p.name), `${c.name}, ${lookName(v.look)}`) as { node: TextNode; label: string }[]) : [];
    });
    for (const { node: text, label } of reach) {
      await settle(walk, text, label, keyOf(text), [{
        field: "property",
        want: p.name,
        // Words someone took off it and wrote anew are written over, so they are named.
        now: () => (reaches(text) === property ? p.name : [had(text).characters, set.componentPropertyDefinitions[property].defaultValue].includes(text.characters) ? null : `"${text.characters}"`),
        set: () => void (text.componentPropertyReferences = { ...text.componentPropertyReferences, characters: property }),
      }], fresh || walk.made.has(text.id));
    }
    // New first words take away an underline someone put on, in every look at once: each then has its style's.
    if (reach.some(({ node }) => walk.underlined.has(node.id))) for (const words of [`${first} `, first]) set.editComponentProperty(property, { defaultValue: words });
    await settle(walk, set, `${c.name}: ${p.name}`, c.key, [
      { field: `first ${numberIn(property)}`, called: "what it starts with", want: first, now: () => String(set.componentPropertyDefinitions[property].defaultValue), set: () => void set.editComponentProperty(property, { defaultValue: first }) },
    ], fresh);
  }
}

const on = (prop: string) => (layer: Layer) => layer.prop === prop;
/** The texts, or the slots, of a look that are on a property, or on none, and what each is called to a person. */
function reached(layer: Layer, node: SceneNode, is: (layer: Layer) => boolean, label: string): { layer: Layer; node: TextNode | SlotNode; label: string }[] {
  if (is(layer)) return [{ layer, node: node as TextNode | SlotNode, label }];
  if (!layer.layers || !("children" in node)) return [];
  return layer.layers.flatMap((l) => {
    const child = mine(node, `${keyOf(node)}/${l.name}`, l);
    return child ? reached(l, child, is, `${label}, ${l.name}`) : [];
  });
}

async function describe(walk: Walk, c: Component, set: ComponentSetNode, section: SectionNode | undefined, fresh: boolean) {
  const notes = new Set<string>();
  const read = (l: Layer) => {
    if (l.note) notes.add(l.note);
    heldIn(l).forEach(read);
  };
  c.variants.forEach((v) => read(v.tree));
  const about = asKept([c.about, ...notes].join("\n"));
  const link = /^https?:/.test(c.story) ? c.story : "";
  // Where the plugin put it. One that a person has somewhere else stays there, whatever the code calls it.
  const { level } = had(set);
  await settle(walk, set, c.name, c.key, [
    { field: "level", called: "section", want: c.level, now: () => (level && set.parent && keyOf(set.parent) === `section/${level}` ? level : c.level), set: () => takeTo(walk, c, set, section!) },
    { field: "name", want: c.name, theirs: true, now: () => set.name, set: () => void (set.name = c.name) },
    { field: "description", want: about, now: () => set.description, set: () => void (set.description = about), says: "is new" },
    { field: "link", want: link, now: () => set.documentationLinks[0]?.uri ?? "", set: () => void (set.documentationLinks = link ? [{ uri: link }] : []) },
    { field: "fills", want: [], now: () => shownOf(set.fills).map((p) => p.type), set: () => void (set.fills = []) },
  ], fresh);
}

/** What stands round a part: its heading, its description, its two grounds, and its looks' names. */
async function surroundings(walk: Walk, c: Component, set: ComponentSetNode | undefined, section: SectionNode | undefined, quiet: boolean) {
  const near = set && (set.parent?.type === "SECTION" || [...walk.tops].some(([key, n]) => key.startsWith(`${c.key}/`) && n.type !== "COMPONENT" && n.parent?.id === set.parent?.id));
  const home = (near ? set.parent : section) as SectionNode;
  const put = async (key: string, layer: Layer, label: string, behind = false) => {
    // Of a part that isn't there yet, or that someone took away from all this, only what they left has anything to say.
    if (!near && !walk.tops.has(`${c.key}/${key}`)) return { node: null, made: false };
    return top(walk, home, `${c.key}/${key}`, layer, `${c.name}: ${label}`, quiet, behind);
  };
  for (const theme of THEMES) await put(`ground/${theme}`, { name: `${c.name}, ${theme.toLowerCase()} ground`, kind: "frame", fields: {}, fills: [paperOf(walk, theme)] }, `its ${theme.toLowerCase()} ground`, true);
  await put("heading", heading(walk, `${c.name}, heading`, c.name), "its heading");
  await put("about", { ...words(walk, `${c.name}, description`, c.about), fields: { width: plainly(640) } }, "its description");
  if (/^https?:/.test(c.story)) {
    const link = await put("link", { ...words(walk, `${c.name}, link`, "Open in Storybook"), fields: { textDecoration: plainly("UNDERLINE") } }, "its link");
    const text = link.node as TextNode | null;
    // Settled as its words are, so that a Draw stopped before it, and a new address in the code, are both put right.
    if (text) await settle(walk, text, `${c.name}: its link`, `${c.key}/link`, [{
      field: "address",
      want: c.story,
      now: () => (text.hyperlink as HyperlinkTarget | null)?.value ?? "",
      set: () => void (text.hyperlink = { type: "URL", value: c.story }),
      says: "is new",
    }], link.made);
  }
  for (const v of c.variants) {
    const { Theme, ...rest } = v.look;
    await put(`name/${lookName(v.look)}`, words(walk, `${c.name}, name of ${lookName(v.look)}`, Object.values(rest).join(", ") || Theme, Theme), `the name of ${lookName(v.look)}`);
  }
}

/** What the stamp says: which code the file shows, in which fonts if a person chose them, and the day it was drawn. */
export const stampOf = ({ project, version, commit, chosenFonts: fonts }: Kit, day: string) =>
  `${project} ${version}, commit ${commit}${fonts.length ? `, in ${fonts.join(" and ")} in place of the computer's own fonts` : ""}, drawn ${day}`;

/** Every variable shown once: a colour in both themes, a size as long as it is, a corner as round, the rest in words. */
export async function drawFoundations(walk: Walk, today: string) {
  const section = walk.tops.get("section/Foundations") as SectionNode | undefined;
  const { kit } = walk;
  const said = walk.tops.get("stamp") as TextNode | undefined;
  // The day is no change by itself: it is written when something else was drawn.
  const kept = said?.characters.startsWith(stampOf(kit, "")) ? said.characters : stampOf(kit, today);
  await top(walk, section, "stamp", words(walk, "stamp", kept), "The stamp: version, commit and date");

  const groups = new Map<string, Keyed[]>();
  const add = (group: string, row: Keyed) => void groups.set(group, [...(groups.get(group) ?? []), row]);
  const title = (name: string) => (name.includes("/") ? `${name[0].toUpperCase()}${name.slice(1, name.indexOf("/"))}` : "Others").replace(/-/g, " ");
  for (const v of kit.variables) {
    if (v.collection === "Colour dark") continue;
    const colour = v.collection === "Colour light";
    const cell: Layer = { name: "sample", kind: "frame", fields: { layoutMode: plainly("HORIZONTAL"), counterAxisAlignItems: plainly("CENTER"), width: plainly(colour ? 104 : 128), height: plainly(32) }, layers: colour ? THEMES.map((t) => swatch(walk, inTheme(v.key, t), t)) : sample(walk, v) };
    const value = colour ? THEMES.map((t) => String(kit.variables.find((o) => o.key === inTheme(v.key, t))?.code)).join(" and ") : String(v.code);
    add(colour ? `${title(v.name)}, colours` : title(v.name), row(v, [cell, words(walk, "name", v.name), words(walk, "value", value)]));
  }
  for (const s of kit.textStyles) add("Text styles", row(s, [{ ...words(walk, "sample", s.name), style: s.key }, words(walk, "size", `${s.fields.fontSize.value} on ${String(s.fields.lineHeight.value).toLowerCase()}`)]));
  leaveLast(walk, groups);
  for (const [name, rows] of groups) {
    const column: Layer = { name, kind: "frame", fields: { layoutMode: plainly("VERTICAL"), itemSpacing: plainly(8) }, layers: [heading(walk, "heading", name, 20), ...rows] };
    await top(walk, section, `foundations/${name}`, column, `Foundations: ${name}`);
  }
  leaveLast(walk, groups);
  sayLeft(walk, groups);
  if (walk.write) placeGroups(walk);
}

/** The groups that are on the page, by name. */
const groupsOf = (walk: Walk) => new Map([...walk.tops].flatMap(([key, n]) => (/^foundations\/[^/]+$/.test(key) && n.type === "FRAME" ? [[key.split("/")[1], n] as const] : [])));

/** Puts the rows that aren't a group's own last in it: the others are then in their order, each new one in its place. */
function leaveLast(walk: Walk, groups: Map<string, Keyed[]>) {
  if (!walk.write) return;
  for (const [name, n] of groupsOf(walk)) {
    const own = new Set(groups.get(name)?.map((r) => r.key));
    for (const r of n.children.filter((c) => isRow(keyOf(c)) && !own.has(keyOf(c)))) n.appendChild(r);
  }
}

const GONE = "no longer in the code";
/** The rows of tokens the code dropped: marked while the token is still in the file, then said, as a group without rows is. */
function sayLeft(walk: Walk, groups: Map<string, Keyed[]>) {
  const known = new Set([...groups.values()].flat().map((r) => r.key));
  const still = new Set([...walk.variables.keys(), ...walk.styles.keys()].map(rowKey));
  for (const [key, row] of walk.tops) {
    if (!isRow(key) || known.has(key)) continue;
    const label = `Foundations, ${row.name}`;
    const text = "children" in row && (row.children.find((c) => [`${key}/value`, `${key}/size`].includes(keyOf(c))) as TextNode | undefined);
    if (!still.has(key)) gone(walk, key, label);
    else if (text && text.characters !== GONE) {
      walk.changes.push({ key, what: "change", says: `${label} is marked as ${GONE}` });
      walk.unexplained.push({ layer: label, field: "words", value: text.characters, reason: "the code no longer has it" });
      if (!walk.write) continue;
      text.characters = GONE;
      learn(text, "characters", GONE);
    }
  }
  for (const [name, n] of groupsOf(walk)) {
    if (!groups.has(name) && !n.children.some((c) => isRow(keyOf(c)) && !known.has(keyOf(c)))) gone(walk, keyOf(n), `Foundations: ${name}`);
  }
}

const row = ({ key, name }: { key: string; name: string }, layers: Layer[]): Keyed => ({ key: rowKey(key), name, kind: "frame", fields: { layoutMode: plainly("HORIZONTAL"), counterAxisAlignItems: plainly("CENTER"), itemSpacing: plainly(16) }, layers });
/** The same colour's key in either theme. */
const inTheme = (light: string, theme: (typeof THEMES)[number]) => light.replace("Colour light/", `Colour ${theme.toLowerCase()}/`);
const swatch = (walk: Walk, key: string, theme: (typeof THEMES)[number]): Layer => ({
  name: theme.toLowerCase(),
  kind: "frame",
  fields: { width: plainly(52), height: plainly(32), strokeWeight: plainly(1) },
  fills: [paperOf(walk, theme), tiedTo(key)],
  strokes: [inkOf(walk, "Light")],
});
function sample(walk: Walk, v: Walk["kit"]["variables"][number]): Layer[] {
  const tie = { value: Number(v.value), tie: v.key };
  const ink = inkOf(walk, "Light");
  if (v.scopes.includes("CORNER_RADIUS")) return [{ name: "corner", kind: "frame", fields: { width: plainly(48), height: plainly(32), cornerRadius: tie, strokeWeight: plainly(1) }, fills: [], strokes: [ink] }];
  const long = ["GAP", "WIDTH_HEIGHT", "STROKE_FLOAT"].some((s) => v.scopes.includes(s));
  return long && typeof v.value === "number" && v.value >= 0.01 && v.value <= 128 ? [{ name: "length", kind: "frame", fields: { width: tie, height: plainly(8) }, fills: [ink] }] : [];
}

/** The parts in use, light on the left and dark on the right. */
export async function drawExamples(walk: Walk) {
  const section = walk.tops.get("section/Examples") as SectionNode | undefined;
  const { examples } = walk.kit;
  if (!examples.length) return;
  for (const theme of THEMES) await top(walk, section, `examples/ground/${theme}`, { name: `${theme.toLowerCase()} ground`, kind: "frame", fields: {}, fills: [paperOf(walk, theme)] }, `Examples: the ${theme.toLowerCase()} ground`, false, true);
  for (const e of examples) await top(walk, section, e.key, { ...e.tree, name: e.name }, `The example ${e.name}, ${e.theme.toLowerCase()}`);
}
