// The page: five sections, each part on a light and a dark ground with its looks named, every variable shown, and the
// parts in use. What is placed here is placed once: a person may move it, and drawing again leaves it where it is,
// unless something new needs room.
import { heldIn, insideOut, lookName, standsOn, type Component, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { isRow, keep, keyOf, mark, note, noted, own, rowKey } from "./keys.ts";
import { drawLayer, mine, plainly, tiedTo, type Keyed } from "./layers.ts";
import { lookIn, nameOf, strayLook } from "./looks.ts";
import { shownOf } from "./paint.ts";
import { numberIn, propertyOf, reaches } from "./properties.ts";
import { gone, learn, settle, type Walk } from "./settle.ts";
import { offers } from "./slots.ts";

export const SECTIONS = ["Foundations", "Atoms", "Molecules", "Organisms", "Examples"] as const;
const THEMES = ["Light", "Dark"] as const;
const EDGE = 48;
const ROOM = 32;
const APART = 96;
/** Kept free over a set, where Figma writes its name, as large at any zoom. */
const LABEL = 56;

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
  for (const [key, all] of found) {
    walk.tops.set(key, own(all)!);
    if (parts.has(key)) for (const n of all) if (n !== own(all)) walk.unexplained.push({ layer: `A second ${parts.get(key)}`, field: "layer", value: "there", reason: "the code has one" });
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

/**
 * Whether what stands on this is still to be laid out: new, or left by a Draw that stopped before it came to that. What
 * is laid out is marked so, and is then a person's to move.
 */
function toLay(walk: Walk, on: SectionNode | ComponentSetNode | undefined, key: string, label: string, made: boolean) {
  const left = on !== undefined && !note(on, "laid");
  if (left && !walk.changes.some((c) => c.key === key || c.key.startsWith(`${key}/`))) walk.changes.push({ key, what: "change", says: `${label}: put in its place` });
  return walk.write && on !== undefined && (left || made);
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
  const bold = walk.kit.textStyles.reduce((a, b) => (Number(b.fields.fontWeight.value) > Number(a.fields.fontWeight.value) ? b : a)).fields;
  return { name, kind: "text", words: said, fills: [inkOf(walk, "Light")], fields: { fontFamily: plainly(bold.fontFamily.value), fontWeight: plainly(bold.fontWeight.value), fontSize: plainly(size) } };
};
const bottom = (section: SectionNode, but: readonly SceneNode[] = []) => section.children.reduce((y, n) => (but.includes(n) ? y : Math.max(y, n.y + n.height)), 0);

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
  let moved = fresh;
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
      moved = true;
    }
    // In a plan, one that goes on under another key has its old one still, and so has all it holds.
    const it = node ?? stray;
    if (it) await drawLayer(walk, it, { ...v.tree, fields: v.tree.fields }, { parent: set ?? section!, index: 0, key: keyOf(it), label: `${c.name}, ${name}`, quiet: made });
  }
  if (set) {
    await properties(walk, c, set, fresh);
    await describe(walk, c, set, fresh);
  }
  if (await surroundings(walk, c, set, section, fresh)) moved = true;
  if (!set) return;
  if (toLay(walk, set, c.key, c.name, moved)) {
    arrange(walk, c, set, !note(set, "laid"));
    keep(set, "laid", "yes");
  }
}

/** Whether a property the part once had is gone from it: a person deleted it. */
const isLost = (walk: Walk, set: ComponentSetNode, name: string) => note(set, `property/${name}`) !== "" && !propertyOf(walk, set, name);
function sayLost(walk: Walk, c: Component, name: string) {
  walk.changes.push({ key: `${c.key}/property/${name}`, what: "by hand", says: `${c.name}: its property ${name} was deleted by hand` });
  walk.unexplained.push({ layer: c.name, field: "property", value: "not there", reason: `the code has ${name}` });
}

/**
 * A property that the code calls something else is the same one: its layers are on it, and the kit no longer has the name
 * it was made under. So copies keep what they hold. One that a person gave a name of their own keeps that.
 */
function renameProperties(walk: Walk, c: Component, set: ComponentSetNode) {
  for (const p of c.props) {
    if (note(set, `property/${p.name}`)) continue;
    const on = c.variants.flatMap((v) => {
      const look = lookIn(walk, set, `${c.key}/${lookName(v.look)}`);
      return look ? reached(v.tree, look, p.name, "").flatMap(({ node }) => reaches(node) ?? []) : [];
    });
    const old = noted(set, "property/").filter((name) => !c.props.some((o) => o.name === name));
    const was = old.find((name) => on.some((id) => numberIn(id) === note(set, `property/${name}`)));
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
      return look ? (reached(v.tree, look, p.name, `${c.name}, ${lookName(v.look)}`) as { node: TextNode; label: string }[]) : [];
    });
    for (const { node: text, label } of reach) {
      await settle(walk, text, label, keyOf(text), [{
        field: "property",
        want: p.name,
        // Words someone took off it and wrote anew are written over, so they are named.
        now: () => (text.componentPropertyReferences?.characters === property ? p.name : text.characters === set.componentPropertyDefinitions[property].defaultValue ? null : `"${text.characters}"`),
        set: () => void (text.componentPropertyReferences = { ...text.componentPropertyReferences, characters: property }),
      }], fresh || walk.made.has(text.id));
    }
    // New first words take away an underline someone put on, in every look at once: each then has its style's.
    if (reach.some(({ node }) => walk.underlined.has(node.id))) for (const words of [`${first} `, first]) set.editComponentProperty(property, { defaultValue: words });
    await settle(walk, set, `${c.name}: ${p.name}`, c.key, [
      { field: `first ${numberIn(property)}`, called: `first ${p.name}`, want: first, now: () => String(set.componentPropertyDefinitions[property].defaultValue), set: () => void set.editComponentProperty(property, { defaultValue: first }) },
    ], fresh);
  }
}

/** The texts, or the slots, of a look that a property reaches, and what each is called to a person. */
function reached(layer: Layer, node: SceneNode, prop: string, label: string): { node: TextNode | SlotNode; label: string }[] {
  if (layer.prop !== undefined && layer.prop === prop) return [{ node: node as TextNode | SlotNode, label }];
  if (!layer.layers || !("children" in node)) return [];
  return layer.layers.flatMap((l) => {
    const child = mine(node, `${keyOf(node)}/${l.name}`, l);
    return child ? reached(l, child, prop, `${label}, ${l.name}`) : [];
  });
}

async function describe(walk: Walk, c: Component, set: ComponentSetNode, fresh: boolean) {
  const notes = new Set<string>();
  const read = (l: Layer) => {
    if (l.note) notes.add(l.note);
    heldIn(l).forEach(read);
  };
  c.variants.forEach((v) => read(v.tree));
  const about = [c.about, ...notes].join("\n");
  const link = /^https?:/.test(c.story) ? c.story : "";
  await settle(walk, set, c.name, c.key, [
    { field: "name", want: c.name, theirs: true, now: () => set.name, set: () => void (set.name = c.name) },
    { field: "description", want: about, now: () => set.description, set: () => void (set.description = about), says: "is new" },
    { field: "link", want: link, now: () => set.documentationLinks[0]?.uri ?? "", set: () => void (set.documentationLinks = link ? [{ uri: link }] : []) },
    { field: "fills", want: [], now: () => shownOf(set.fills).map((p) => p.type), set: () => void (set.fills = []) },
  ], fresh);
}

/** What stands round a part: its heading, its description, its two grounds, and its looks' names. Says whether any is new. */
async function surroundings(walk: Walk, c: Component, set: ComponentSetNode | undefined, section: SectionNode | undefined, quiet: boolean) {
  const home = (set?.parent?.type === "SECTION" ? set.parent : section) as SectionNode;
  let made = false;
  const put = async (key: string, layer: Layer, label: string, behind = false) => {
    // In the plan of a part that isn't there, only what someone left of it has anything to say.
    if (!set && !walk.tops.has(`${c.key}/${key}`)) return { node: null, made: false };
    const t = await top(walk, home, `${c.key}/${key}`, layer, `${c.name}: ${label}`, quiet, behind);
    made ||= t.made;
    return t;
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
  return made;
}

/** Lays a part's looks out, a row for each theme, on their grounds. */
function arrange(walk: Walk, c: Component, set: ComponentSetNode, fresh: boolean) {
  const at = (key: string) => walk.tops.get(`${c.key}/${key}`) as (SceneNode & LayoutMixin) | undefined;
  const rows = THEMES.map((theme) => c.variants.filter((v) => v.look.Theme === theme).map((v) => ({
    node: lookIn(walk, set, `${c.key}/${lookName(v.look)}`)!,
    name: at(`name/${lookName(v.look)}`),
  })));
  const wide: number[] = [];
  for (const row of rows) row.forEach(({ node, name }, i) => void (wide[i] = Math.max(wide[i] ?? 0, node.width, name?.width ?? 0)));
  const width = wide.reduce((x, w) => x + w + ROOM * 1.5, ROOM * 0.5);
  const above = ROOM + 22 + 16;
  const tall = rows.map((row) => above + Math.max(0, ...row.map(({ node }) => node.height)) + ROOM * 1.5);
  const headings = ["heading", "about", "link"].map(at).filter((n) => n !== undefined);
  if (fresh) {
    const under = bottom(set.parent as SectionNode, [set, ...headings, ...THEMES.map((t) => at(`ground/${t}`)!), ...rows.flat().map((r) => r.name!)]);
    set.x = EDGE;
    set.y = (under ? under + APART : EDGE) + headings.reduce((h, n) => h + n.height + 12, LABEL - 12);
  }
  let y = set.y - LABEL + 12;
  for (const n of [...headings].reverse()) {
    y -= n.height + 12;
    n.x = set.x;
    n.y = y;
  }
  let down = 0;
  rows.forEach((row, r) => {
    let across = ROOM;
    row.forEach(({ node, name }, i) => {
      node.x = across;
      node.y = down + above;
      if (name) {
        name.x = set.x + across;
        name.y = set.y + down + ROOM;
      }
      across += wide[i] + ROOM * 1.5;
    });
    const ground = at(`ground/${THEMES[r]}`);
    if (ground) {
      ground.resize(width, tall[r]);
      ground.x = set.x;
      ground.y = set.y + down;
    }
    down += tall[r];
  });
  set.resizeWithoutConstraints(width, down);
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
  // Where all of it stood, before the first row is drawn.
  const had = new Map([...(said ? [said] : []), ...groupsOf(walk).values()].map((n) => [n as Box & BaseNode, boxOf(n)]));
  const placed = [await top(walk, section, "stamp", words(walk, "stamp", kept), "The stamp: version, commit and date")];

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
    placed.push(await top(walk, section, `foundations/${name}`, column, `Foundations: ${name}`));
  }
  leaveLast(walk, groups);
  sayLeft(walk, groups);
  if (!toLay(walk, section, "foundations", "The Foundations", placed.some((p) => p.made))) return walk.write ? makeRoom(had) : undefined;
  keep(section!, "laid", "yes");
  // Those the code no longer has come after the rest.
  const left = [...groupsOf(walk)].filter(([name, n]) => !groups.has(name) && n.parent?.id === section!.id).map(([, n]) => n);
  let [x, y, right] = [EDGE, EDGE, 0];
  [...placed.map((p) => p.node as FrameNode), ...left].forEach((n, i) => {
    if (i && y > EDGE * 2.5 && y + n.height > 1600) [x, y] = [x + right + APART, EDGE * 2.5];
    if (y === EDGE * 2.5) right = 0;
    n.x = x;
    n.y = y;
    if (i) right = Math.max(right, n.width);
    y = i ? y + n.height + 48 : EDGE * 2.5;
  });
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
  let made = false;
  for (const theme of THEMES) made = (await top(walk, section, `examples/ground/${theme}`, { name: `${theme.toLowerCase()} ground`, kind: "frame", fields: {}, fills: [paperOf(walk, theme)] }, `Examples: the ${theme.toLowerCase()} ground`, false, true)).made || made;
  for (const e of examples) made = (await top(walk, section, e.key, { ...e.tree, name: e.name }, `The example ${e.name}, ${e.theme.toLowerCase()}`)).made || made;
  if (!toLay(walk, section, "examples", "The Examples", made)) return;
  keep(section!, "laid", "yes");
  const at = (theme: string) => examples.filter((e) => e.theme === theme).map((e) => walk.tops.get(e.key) as InstanceNode);
  let x = EDGE;
  for (const theme of THEMES) {
    let y = EDGE + ROOM;
    const nodes = at(theme);
    for (const n of nodes) {
      n.x = x + ROOM;
      n.y = y;
      y += n.height + ROOM;
    }
    const ground = walk.tops.get(`examples/ground/${theme}`) as RectangleNode;
    const width = Math.max(200, ...nodes.map((n) => n.width)) + 2 * ROOM;
    ground.resize(width, Math.max(y - EDGE, 2 * ROOM));
    ground.x = x;
    ground.y = EDGE;
    x += width;
  }
}

interface Box { x: number; y: number; width: number; height: number }
const boxOf = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });

/** Grows each section round what it holds. */
export function fitSections(walk: Walk) {
  const all = SECTIONS.flatMap((name) => (walk.tops.get(`section/${name}`) as SectionNode | undefined) ?? []);
  const had = new Map(all.map((s) => [s as Box & BaseNode, boxOf(s)]));
  for (const s of all) {
    const fitted = note(s, "fitted") !== "";
    const right = s.children.reduce((x, n) => Math.max(x, n.x + n.width), 320);
    s.resizeWithoutConstraints(Math.max(right + EDGE, fitted ? s.width : 0), Math.max(bottom(s) + EDGE, fitted ? s.height : 0));
    keep(s, "fitted", "yes");
  }
  makeRoom(had);
}

/**
 * Moves on, right or down, what was beside or under another that has grown and is now in its way. It keeps the room it had,
 * up to what the plugin gives. The rest stay: a person may have put them anywhere.
 */
function makeRoom(had: Map<Box & BaseNode, Box>) {
  const all = [...had].map(([node, was]) => ({ node, was, is: boxOf(node), home: node.parent?.id }));
  // Who was beside whom is asked of where they were, so no two can push each other on. One that moves down can come beside
  // another, so it is gone through again, once for each at most.
  for (let round = 0, moved = true; moved && round < all.length; round++) {
    moved = false;
    for (const [at, size, side, breadth] of [["x", "width", "y", "height"], ["y", "height", "x", "width"]] as const) {
      for (const o of [...all].sort((a, b) => a.was[at] - b.was[at])) for (const s of all) {
        const gap = o.was[at] - s.was[at] - s.was[size];
        const next = s.is[at] + s.is[size] + Math.min(gap, APART);
        const facing = o.is[side] < s.is[side] + s.is[breadth] && s.is[side] < o.is[side] + o.is[breadth];
        if (o === s || o.home !== s.home || gap < 0 || !facing || next <= o.is[at] + 0.01) continue;
        o.is[at] = next;
        moved = true;
      }
    }
  }
  for (const { node, is } of all) for (const at of ["x", "y"] as const) if (Math.abs(node[at] - is[at]) > 0.01) node[at] = is[at];
}
