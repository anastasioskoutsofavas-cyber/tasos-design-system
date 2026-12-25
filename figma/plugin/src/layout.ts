// Where things stand on the page. Whenever something is drawn, all of it is laid out as in a new file, so that what grew
// has its room; but what a person moved is theirs to place, and stays. Parts, groups of tokens and sections keep the
// places they have, and only make room for one another. What a person put at one of them goes where that goes.
import { lookName, type Component } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, keyOf, note, UNPLACED } from "./keys.ts";
import { lookIn } from "./looks.ts";
import type { Walk } from "./settle.ts";

export const SECTIONS = ["Foundations", "Atoms", "Molecules", "Organisms", "Examples"] as const;
export const THEMES = ["Light", "Dark"] as const;
export const APART = 96;
const EDGE = 48;
const ROOM = 32;
/** Kept free over a set, where Figma writes its name, as large at any zoom. */
const LABEL = 56;
/** Where the groups of tokens start, under the stamp, and how far down a column of them goes. */
const [START, DEEP] = [EDGE * 2.5, 1600];

interface Size { width: number; height: number }
interface Box extends Size { x: number; y: number }
/** What things can stand free in. */
type Home = SectionNode | PageNode | FrameNode | GroupNode;

const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
const meet = (a: Box, b: Box) => a.x + 0.01 < b.x + b.width && b.x + 0.01 < a.x + a.width && a.y + 0.01 < b.y + b.height && b.y + 0.01 < a.y + a.height;
const boxOf = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });
const around = (all: readonly Box[]): Box => {
  const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
  return { x, y, width: Math.max(...all.map((b) => b.x + b.width)) - x, height: Math.max(...all.map((b) => b.y + b.height)) - y };
};
const bottom = (all: readonly Box[]) => Math.max(0, ...all.map((b) => b.y + b.height));
/** How far two are from one another: 0 when they meet. */
const between = (a: Box, b: Box) => Math.hypot(Math.max(0, b.x - a.x - a.width, a.x - b.x - b.width), Math.max(0, b.y - a.y - a.height, a.y - b.y - b.height));

/** Whether a thing is one the plugin made: a double of it has all that is written on it, but says another's id. */
const made = (n: SceneNode) => note(n, "id") === n.id;

/** Where the plugin put a thing, and the size it had or was given then. None for one it hasn't put anywhere yet. */
export function given(n: SceneNode): Box | null {
  const at = made(n) && note(n, "at");
  if (!at || at === UNPLACED) return null;
  const [x, y, width, height] = at.split(" ").map(Number);
  return { x, y, width, height };
}
const remember = (n: SceneNode, { x, y, width, height }: Box) => void (made(n) && keep(n, "at", [x, y, width, height].join(" ")));
function put(n: SceneNode, x: number, y: number, { width, height }: Size = n) {
  if (!near(n.x, x)) n.x = x;
  if (!near(n.y, y)) n.y = y;
  remember(n, { x, y, width, height });
}
/** Moves a thing on. If it was put where it was it still is, wherever it goes. */
function move(n: SceneNode, dx: number, dy: number, size: Size | null = given(n)) {
  const at = given(n);
  if (Math.abs(dx) > 0.01) n.x += dx;
  if (Math.abs(dy) > 0.01) n.y += dy;
  if (at && size) remember(n, { x: at.x + dx, y: at.y + dy, width: size.width, height: size.height });
}
/** So that a thing is put in its place anew, as one that was out of what holds it is. */
export const forget = (n: SceneNode) => keep(n, "at", UNPLACED);

/** Whether a thing stands as it was put beside another, however far both have gone since. */
function along(n: SceneNode, by: SceneNode) {
  const [at, from] = [given(n), given(by)];
  return at !== null && from !== null && near(n.x - by.x, at.x - from.x) && near(n.y - by.y, at.y - from.y);
}
/** Whether a thing is still where it was put, by itself or with what it belongs to. If not, a person moved it. */
function ours(n: SceneNode, by?: SceneNode) {
  const at = given(n);
  return !at || (near(n.x, at.x) && near(n.y, at.y)) || (by !== undefined && along(n, by));
}

/** Only the layout gives a set or a ground its size: what is noted of it is the size it was to have. */
const sized = (n: SceneNode) => n.type === "COMPONENT_SET" || /\/ground\//.test(keyOf(n));

/** Gives a set or a ground its size. One that a person made larger stays as large. */
function fill(n: ComponentSetNode | RectangleNode | FrameNode, { width, height }: Size) {
  const at = given(n);
  const theirs = at !== null && !(near(at.width, n.width) && near(at.height, n.height));
  n.resizeWithoutConstraints(theirs ? Math.max(width, n.width) : width, theirs ? Math.max(height, n.height) : height);
}

/**
 * Lays out the kit's own, and after them what it no longer has. One that a person moved stays where they put it, until
 * another would come to lie over it: then it goes back among the others, or after them when it isn't the kit's. Two that
 * lay over one another already do so on purpose. `top` is the room each needs over it, for its name; two that stood closer
 * than that may, as long as neither comes over the other. Gives back the room of each laid.
 */
function lay(own: readonly SceneNode[], rest: readonly SceneNode[], by: SceneNode | undefined, top: number, cells: (after: readonly SceneNode[]) => Map<string, Box>): Map<string, Box> {
  const all = new Map([...own, ...rest].map((n) => [n.id, n]));
  const over = (n: SceneNode, size: Size = n): Box => ({ x: n.x, y: n.y - top, width: size.width, height: size.height + top });
  const bare = (box: Box): Box => ({ ...box, y: box.y + top, height: box.height - top });
  // At the size each had, so that one that has grown over another is seen to have.
  const was = new Map([...all].flatMap(([id, n]) => {
    const box = made(n) ? given(n) && over(n, given(n)!) : over(n);
    return box ? [[id, box] as const] : [];
  }));
  const meets = (id: string, box: Box, others: Iterable<readonly [string, Box]>) => [...others].some(([o, other]) => {
    const [a, b] = [was.get(id), was.get(o)];
    if (o === id) return false;
    return a && b && meet(a, b) ? !meet(bare(a), bare(b)) && meet(bare(box), bare(other)) : meet(box, other);
  });
  const back = new Set(own.filter((n) => ours(n, by)).map((n) => n.id));
  const after = rest.filter((n) => given(n) && ours(n, by));
  for (;;) {
    const laid = new Map([...cells(after)].filter(([id]) => back.has(id) || after.some((n) => n.id === id)));
    const is = [...all].map(([id, n]) => [id, laid.get(id) ?? over(n)] as const);
    const inWay = is.filter(([id, box]) => !laid.has(id) && meets(id, box, is));
    if (!inWay.length) {
      for (const [id, n] of all) {
        const [cell, at] = [laid.get(id), given(n)];
        if (cell) put(n, cell.x, cell.y + top);
        else if (at) remember(n, { ...at, width: n.width, height: n.height });
      }
      return laid;
    }
    for (const [id] of inWay) if (own.some((n) => n.id === id)) back.add(id); else after.push(all.get(id)!);
  }
}

/** The row a look belongs in, by its theme. */
const rowOf = (n: SceneNode) => Math.max(0, THEMES.findIndex((theme) => n.name.split(", ").includes(`Theme=${theme}`)));

/** What stands round a part, by what it is: its heading, its grounds, its looks' names. */
const besides = (walk: Walk, c: Component, set: ComponentSetNode) =>
  new Map([...walk.tops].flatMap(([key, n]) => (key.startsWith(`${c.key}/`) && n.type !== "COMPONENT" && n.parent?.id === set.parent?.id ? [[key.slice(c.key.length + 1), n] as const] : [])));

/** Takes a part to another section, under what stands there, with all that stands round it as it stood. */
export function takeTo(walk: Walk, c: Component, set: ComponentSetNode, to: SectionNode) {
  const its = new Set([set, ...besides(walk, c, set).values()].map((n) => n.id));
  const all = (set.parent as SectionNode).children.filter((n) => its.has(n.id));
  const [{ x, y }, under] = [around(all.map(boxOf)), bottom(to.children)];
  const [dx, dy] = [EDGE - x, (under ? under + APART : EDGE) - y];
  for (const n of all) {
    const [at, was] = [given(n), boxOf(n)];
    to.appendChild(n);
    n.x = was.x + dx;
    n.y = was.y + dy;
    if (at) remember(n, { ...at, x: at.x + dx, y: at.y + dy });
  }
}

/** Lays a part out: its looks in a row for each theme, each under its name, on their grounds, with its heading over it. */
export function arrange(walk: Walk, c: Component, set: ComponentSetNode) {
  const beside = besides(walk, c, set);
  // A set that a person gave auto layout lays itself out, and what they put round it is theirs.
  const itself = set.layoutMode !== "NONE";
  const free = new Set([...beside].filter(([key, n]) => ours(n, set) && !(itself && given(n) && /^(name|ground)\//.test(key))).map(([, n]) => n.id));

  const headings = ["heading", "about", "link"].flatMap((key) => beside.get(key) ?? []);
  if (!given(set) && set.parent?.type === "SECTION") {
    const under = bottom(set.parent.children.filter((n) => n.id !== set.id && ![...beside.values()].some((b) => b.id === n.id)));
    set.x = EDGE;
    set.y = (under ? under + APART : EDGE) + headings.reduce((h, n) => h + n.height + 12, LABEL - 12);
  }
  let y = set.y - LABEL + 12;
  for (const n of [...headings].reverse()) {
    y -= n.height + 12;
    if (free.has(n.id)) put(n, set.x, y);
  }

  const rows = THEMES.map((theme) => c.variants.filter((v) => v.look.Theme === theme).map((v) => lookIn(walk, set, `${c.key}/${lookName(v.look)}`)!));
  const own = rows.flat();
  const name = (n: SceneNode) => (made(n) ? beside.get(`name/${keyOf(n).slice(c.key.length + 1)}`) : undefined);
  const wide = (n: SceneNode) => Math.max(n.width, name(n)?.width ?? 0);
  const top = Math.max(22, ...own.map((n) => name(n)?.height ?? 0)) + 16;
  let size: Size = set;
  let tall = THEMES.map(() => set.height / THEMES.length);
  if (!itself) {
    const laid = lay(own, set.children.filter((n) => !own.some((o) => o.id === n.id)), undefined, top, (after) => {
      const cells = new Map<string, Box>();
      const columns: number[] = [];
      for (const row of rows) row.forEach((n, i) => void (columns[i] = Math.max(columns[i] ?? 0, wide(n))));
      const end = columns.reduce((x, w) => x + w + ROOM * 1.5, ROOM);
      let [right, down] = [end, 0];
      tall = rows.map((row, r) => {
        const last = after.filter((n) => rowOf(n) === r);
        let across = ROOM;
        for (const [n, width] of [...row.map((n, i) => [n, columns[i]] as const), ...last.map((n) => [n, wide(n)] as const)]) {
          if (n === last[0]) across = end;
          cells.set(n.id, { x: across, y: down + ROOM, width, height: top + n.height });
          across += width + ROOM * 1.5;
        }
        right = Math.max(right, across);
        const height = ROOM + top + Math.max(0, ...[...row, ...last].map((n) => n.height)) + ROOM * 1.5;
        down += height;
        return height;
      });
      size = { width: right - ROOM / 2, height: down };
      return cells;
    });
    const theirs = set.children.filter((n) => !laid.has(n.id));
    size = { width: Math.max(size.width, ...theirs.map((n) => n.x + n.width + ROOM)), height: Math.max(size.height, ...theirs.map((n) => n.y + n.height + ROOM)) };
    fill(set, size);
  }
  for (const n of set.children) {
    const its = name(n);
    if (its && free.has(its.id)) put(its, set.x + n.x, set.y + n.y - top);
  }
  let down = 0;
  THEMES.forEach((theme, r) => {
    const ground = beside.get(`ground/${theme}`) as RectangleNode | undefined;
    // The last reaches down to the end of the set, under what a person added there.
    const its = { width: set.width, height: r === THEMES.length - 1 ? set.height - down : tall[r] };
    if (ground && free.has(ground.id)) {
      fill(ground, its);
      put(ground, set.x, set.y + down, its);
    }
    down += tall[r];
  });
  remember(set, { x: set.x, y: set.y, ...size });
}

/** The parts in use, light on the left and dark on the right, each column on its ground. */
function arrangeExamples(walk: Walk, had: readonly Thing[]) {
  const section = walk.tops.get("section/Examples") as SectionNode | undefined;
  if (!section) return;
  const here = (key: string) => {
    const n = walk.tops.get(key);
    return n && n.parent?.id === section.id ? [n] : [];
  };
  const own = THEMES.map((theme) => walk.kit.examples.filter((e) => e.theme === theme).flatMap((e) => here(e.key)));
  const grounds = THEMES.map((theme) => here(`examples/ground/${theme}`)[0] as RectangleNode | undefined);
  const on = grounds.map((ground) => had.find(({ nodes }) => nodes.some((n) => n.id === ground?.id))?.nodes ?? []);
  const [first, second] = grounds;
  const follows = first && second && (!given(second) || along(second, first));
  THEMES.forEach((theme, i) => {
    const ground = grounds[i];
    if (!ground) return;
    const at = i && follows ? { x: first.x + first.width, y: first.y } : ours(ground) ? { x: EDGE + (i && first ? first.width : 0), y: EDGE } : boxOf(ground);
    // All that stands on a ground goes along with it.
    const [dx, dy] = given(ground) ? [at.x - ground.x, at.y - ground.y] : [0, 0];
    for (const n of on[i]) move(n, dx, dy);
    const rest = section.children.filter((n) => ![...own.flat(), ...grounds, ...on[1 - i]].some((o) => o?.id === n.id) && (!made(n) || keyOf(n).endsWith(`/${theme.toLowerCase()}`)));
    let end = 0;
    const cells = lay(own[i], rest, ground, 0, (after) => {
      end = at.y + ROOM;
      return new Map([...own[i], ...after].map((n) => {
        const cell = { x: at.x + ROOM, y: end, width: n.width, height: n.height };
        end += n.height + ROOM;
        return [n.id, cell];
      }));
    });
    const size = { width: Math.max(200, ...own[i].map((n) => n.width), ...[...cells.values()].map((b) => b.width)) + 2 * ROOM, height: Math.max(end - at.y, 2 * ROOM) };
    fill(ground, size);
    put(ground, at.x, at.y, size);
  });
}

const isGroup = (n: SceneNode) => /^foundations\/[^/]+$/.test(keyOf(n)) && n.type === "FRAME" && made(n);

/** Puts the groups of tokens that are new after the rest: down the last column, or in one of their own. */
export function placeGroups(walk: Walk) {
  const section = walk.tops.get("section/Foundations") as SectionNode | undefined;
  const stamp = walk.tops.get("stamp");
  if (!section) return;
  if (stamp && !given(stamp)) put(stamp, EDGE, EDGE);
  for (const n of section.children) {
    if (!isGroup(n) || given(n)) continue;
    const others = section.children.filter((o) => o.id !== n.id && o.id !== stamp?.id && (!isGroup(o) || given(o)));
    const right = (all: readonly SceneNode[]) => Math.max(EDGE - APART, ...all.map((o) => o.x + o.width)) + APART;
    const inOrder = others.filter((o) => isGroup(o) && ours(o));
    const last = inOrder.length ? inOrder.reduce((a, b) => (b.x > a.x + 0.05 || (near(a.x, b.x) && b.y > a.y) ? b : a)) : null;
    const spots = [...(last ? [{ x: last.x, y: last.y + last.height + EDGE }] : []), { x: right(inOrder), y: START }, { x: right(others), y: START }];
    const { x, y } = spots.find((s) => (s.y === START || s.y + n.height <= DEEP) && !others.some((o) => meet({ ...s, width: n.width, height: n.height }, o)))!;
    put(n, x, y);
  }
}

/** One of the plugin's own: where it was, where it is now, and whether it is only words. */
interface Own { was: Box; now: () => Box; words?: boolean }
/**
 * What stands together, as one thing: what is in it, where that was, with what is written over a part and without, what of
 * it a person put there, and by what of the plugin's.
 */
interface Thing { nodes: SceneNode[]; was: Box | null; bare: Box | null; theirs: SceneNode[]; own: Own[] }

/** All of a thing but what is written over a part: its heading, what it is for, and its link. */
const isWords = (n: SceneNode) => n.type === "TEXT" && /\/(heading|about|link)$/.test(keyOf(n));
const bareOf = (nodes: readonly SceneNode[]) => (nodes.every(isWords) ? nodes : nodes.filter((n) => !isWords(n)));

/** The plugin's own that stand together. Of a part each look is one, and each row of them. */
function its(whole: SceneNode, nodes: readonly SceneNode[], was: (n: SceneNode) => Box | null): Own[] {
  // The examples and what is among them are laid out by their ground.
  if (/^examples\//.test(keyOf(whole))) return [];
  const own = nodes.flatMap((n): Own[] => {
    const box = was(n);
    // A ground ends where its part does, also where someone made that larger: only where it starts says something.
    const size = /\/ground\//.test(keyOf(n)) ? { width: 0, height: 0 } : {};
    return box ? [{ was: { ...box, ...size }, now: () => ({ ...boxOf(n), ...size }), words: isWords(n) }] : [];
  });
  if (whole.type !== "COMPONENT_SET") return own;
  const looks = () => whole.children.filter((n) => given(n) && ours(n));
  const on = (n: SceneNode, { width, height }: Size = n): Box => ({ x: whole.x + n.x, y: whole.y + n.y, width, height });
  const rows = THEMES.flatMap((_, r): Own[] => {
    const row = () => looks().filter((n) => rowOf(n) === r);
    return row().length ? [{ was: around(row().map((n) => on(n, given(n)!))), now: () => around(row().map((n) => on(n))) }] : [];
  });
  return [...own, ...looks().map((n) => ({ was: on(n, given(n)!), now: () => on(n) })), ...rows];
}

/** What stands in one place: each part with all that stands round it, the examples on their grounds, and the rest one by one. */
function standing(walk: Walk, home: Home, holding: ReadonlySet<string>): Thing[] {
  const things = new Map<string, SceneNode[]>();
  const by = (n: SceneNode): SceneNode | undefined => {
    const key = keyOf(n);
    if (walk.tops.get(key)?.id !== n.id) return undefined;
    const theme = THEMES.find((t) => key.endsWith(`/${t.toLowerCase()}`)) ?? "Light";
    const whole = walk.tops.get(key.startsWith("example/") ? `examples/ground/${theme}` : key.split("/")[0]);
    return whole && whole.parent?.id === home.id && (whole.type === "COMPONENT_SET" || key.startsWith("example/")) && n.type !== "COMPONENT" && ours(n, whole) ? whole : undefined;
  };
  // What someone left behind when they took a part elsewhere is one thing still.
  const left = (n: SceneNode) => {
    const [part, ...of] = keyOf(n).split("/");
    return of.length && walk.tops.get(part)?.type === "COMPONENT_SET" && n.type !== "COMPONENT" && made(n) && ours(n) ? part : undefined;
  };
  const was = (n: SceneNode): Box | null => {
    const [at, whole] = [given(n), by(n)];
    if (!at) return made(n) && !["SECTION", "PAGE"].includes(n.type) ? null : boxOf(n);
    // One the code no longer has isn't laid out: all of it is where it is.
    const from = whole && (whole.type !== "COMPONENT_SET" || walk.kit.components.some((c) => c.key === keyOf(whole))) && given(whole);
    const { width, height } = sized(n) ? n : at;
    // As it stands to what it belongs to, which someone may have moved without it.
    return { x: from ? whole.x + at.x - from.x : n.x, y: from ? whole.y + at.y - from.y : n.y, width, height };
  };
  for (const n of home.children) {
    const id = by(n)?.id ?? left(n) ?? n.id;
    things.set(id, [...(things.get(id) ?? []), n]);
  }

  const spots = new Map([...things].flatMap(([id, nodes]) => {
    const boxes = nodes.flatMap((n) => was(n) ?? []);
    return boxes.length ? [[id, around(boxes)] as const] : [];
  }));

  // What a person put on one of the plugin's, or beside it no further off than two parts are, stands with the nearest.
  const isWhole = (n: SceneNode) => walk.tops.get(keyOf(n))?.id === n.id && (["COMPONENT_SET", "SECTION"].includes(n.type) || isGroup(n) || /^examples\/ground\//.test(keyOf(n)));
  const wholes = home.children.filter((n) => isWhole(n) && spots.has(n.id));
  const near = home.children.filter((n) => things.has(n.id) && spots.has(n.id) && !isWhole(n) && !holding.has(n.id) && !(made(n) && ours(n))).flatMap((n) => {
    const [first] = wholes.map((to) => ({ n, to, off: between(spots.get(n.id)!, spots.get(to.id)!) })).filter(({ to, off }) => off <= (to.type === "SECTION" ? 0 : APART)).sort((a, b) => a.off - b.off);
    return first ? [first] : [];
  });
  const theirs = new Map(wholes.map((to) => {
    const [its, at] = [spots.get(to.id)!, near.filter((o) => o.to.id === to.id).sort((a, b) => a.off - b.off).map(({ n }) => n)];
    const all = () => around([its, ...at.map((n) => spots.get(n.id)!)]);
    // Together they are clear of all else, so that they and the rest still make room for one another.
    while ([...spots].some(([id, b]) => id !== to.id && !at.some((n) => n.id === id) && meet(b, all()) && !meet(b, its))) at.pop();
    spots.set(to.id, all());
    for (const n of at) spots.delete(n.id);
    return [to.id, at];
  }));
  const taken = new Set([...theirs.values()].flat().map((n) => n.id));
  return [...things].filter(([id]) => !taken.has(id)).map(([id, nodes]) => {
    const [at, whole] = [theirs.get(id) ?? [], wholes.find((n) => n.id === id)];
    const bare = [...bareOf(nodes), ...at].flatMap((n) => was(n) ?? []);
    return { nodes: [...nodes, ...at], was: spots.get(id) ?? null, bare: bare.length ? around(bare) : null, theirs: at, own: whole && at.length ? its(whole, nodes, was) : [] };
  });
}

/**
 * What a person put at a part keeps its place by the edge it comes after, or before the first: under a row that has grown,
 * or after a look that has moved on.
 */
function follow({ theirs, own }: Thing) {
  const off = (n: SceneNode, at: "x" | "y", size: "width" | "height") => {
    // What is written over a part ends where its words do.
    const edges = own.filter(({ words }) => at === "y" || !words).flatMap(({ was, now }) => {
      const is = now();
      return [[was[at], is[at]], [was[at] + was[size], is[at] + is[size]]];
    });
    const before = edges.map(([was]) => was).filter((was) => was < n[at] + 0.05);
    const by = before.length ? Math.max(...before) : Math.min(...edges.map(([was]) => was));
    // A look and its row may have ended at one, and the row goes further now.
    return Math.max(...edges.filter(([was]) => near(was, by)).map(([was, is]) => is - was));
  };
  if (own.length) for (const n of theirs) move(n, off(n, "x", "width"), off(n, "y", "height"));
}

/**
 * Moves on, right or down, what was beside or under another that has grown and is now in its way. It keeps the room it had,
 * up to what the plugin gives. The rest stay: a person may have put them anywhere. Where only what is written over a part
 * lay on another, the two themselves still make room.
 */
function makeRoom(home: Home, things: readonly Thing[]) {
  const all = things.map(({ nodes, was, bare }) => {
    const [box, core] = [around(nodes.map(boxOf)), around(bareOf(nodes).map(boxOf))];
    return { nodes, box, whole: { was: was ?? box, is: boxOf(box) }, bare: { was: bare ?? core, is: core } };
  });
  // Nothing grows out of the top of what holds it.
  const top = { x: -Infinity, y: -1, width: Infinity, height: 1 };
  const wall = { whole: { was: top, is: top }, bare: { was: top, is: top } };
  const walls = home.type === "SECTION" || home.type === "FRAME" ? [wall] : [];
  // Who was beside whom is asked of where they were, so no two can push each other on. One that moves down can come beside
  // another, so it is gone through again, once for each at most.
  for (let turn = 0, moved = true; moved && turn <= all.length; turn++) {
    moved = false;
    for (const [at, size, side, breadth] of [["x", "width", "y", "height"], ["y", "height", "x", "width"]] as const) {
      for (const o of [...all].sort((a, b) => a.whole.was[at] - b.whole.was[at])) for (const s of [...(at === "y" ? walls : []), ...all]) {
        const by = meet(o.whole.was, s.whole.was) ? "bare" : "whole";
        const [a, b] = [o[by], s[by]];
        const gap = a.was[at] - b.was[at] - b.was[size];
        const on = b.is[at] + b.is[size] + Math.min(gap, APART) - a.is[at];
        const facing = s === wall || (a.is[side] < b.is[side] + b.is[breadth] && b.is[side] < a.is[side] + a.is[breadth]);
        if (o === s || gap < 0 || !facing || on <= 0.01) continue;
        o.whole.is[at] += on;
        o.bare.is[at] += on;
        moved = true;
      }
    }
  }
  // What has grown has its room now, and has not grown again next time.
  for (const { nodes, whole: { is }, box } of all) for (const n of nodes) move(n, is.x - box.x, is.y - box.y, sized(n) ? given(n) : n);
}

/** Gives one of the kit's sections its size. One that a person made larger stays as large. */
function fit(s: SectionNode) {
  const fitted = note(s, "fitted") !== "";
  const right = Math.max(320, ...s.children.map((n) => n.x + n.width));
  s.resizeWithoutConstraints(Math.max(right + EDGE, fitted ? s.width : 0), Math.max(bottom(s.children) + EDGE, fitted ? s.height : 0));
  keep(s, "fitted", "yes");
}

/** How far each thing in a frame or a section is from its right and its lower side, but for what has no place yet. */
const sides = (home: Home) => new Map(home.type === "PAGE" || home.type === "GROUP" ? [] : home.children.filter((n) => !made(n) || given(n)).map((n) => {
  const { width, height } = (!sized(n) && given(n)) || n;
  return [n.id, { x: home.width - n.x - width, y: home.height - n.y - height }] as const;
}));
/** Makes one of a person's own larger where what was in it, or is new there, would come out: each keeps the side it had. */
function widen(home: SectionNode | FrameNode, had: ReturnType<typeof sides>) {
  const need = (at: "x" | "y", size: "width" | "height") => Math.max(home[size], ...home.children.flatMap((n) => {
    const side = had.get(n.id)?.[at] ?? EDGE;
    return side < 0 ? [] : [n[at] + n[size] + Math.min(side, EDGE)];
  }));
  const [width, height] = [need("x", "width"), need("y", "height")];
  if (!near(width, home.width) || !near(height, home.height)) home.resizeWithoutConstraints(width, height);
}

/** Puts everything in its place, once all is drawn. It waits for nothing, so that no stop leaves it half done. */
export function layOut(walk: Walk) {
  const sections = SECTIONS.flatMap((name) => (walk.tops.get(`section/${name}`) as SectionNode | undefined) ?? []);
  const parts = walk.kit.components.flatMap((c) => {
    const set = walk.tops.get(c.key) as ComponentSetNode | undefined;
    return set ? [{ c, set }] : [];
  });
  // All that holds a part, up to its page. The innermost comes first: one that grows is in the way of what is beside it.
  const up = (n: BaseNode | null): BaseNode[] => (n ? [n, ...up(n.parent)] : []);
  const isHome = (n: BaseNode): n is Home => ["SECTION", "PAGE", "GROUP"].includes(n.type) || (n.type === "FRAME" && n.layoutMode === "NONE");
  const over = [...sections, ...parts.map(({ set }) => set.parent)].flatMap(up);
  const homes = [...new Map(over.filter(isHome).map((n) => [n.id, n])).values()].sort((a, b) => up(b).length - up(a).length);
  const holding = new Set(over.map((n) => n.id));
  const had = new Map(homes.map((home) => [home.id, standing(walk, home, holding)]));
  const room = new Map(homes.map((home) => [home.id, sides(home)]));

  for (const { c, set } of parts) arrange(walk, c, set);
  arrangeExamples(walk, [...had.values()].flat());
  placeGroups(walk);
  for (const thing of [...had.values()].flat()) follow(thing);
  for (const home of homes) {
    makeRoom(home, had.get(home.id)!);
    if (sections.some((s) => s.id === home.id)) fit(home as SectionNode);
    else if (home.type === "SECTION" || home.type === "FRAME") widen(home, room.get(home.id)!);
  }
}
