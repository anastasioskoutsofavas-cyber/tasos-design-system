// Where things stand on the page. Whenever something is drawn, all of it is laid out as in a new file, so that what grew
// has its room; but what a person moved is theirs to place, and stays. Parts, groups of tokens and sections keep the
// places they have, and only make room for one another.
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
type Home = SectionNode | PageNode;

const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
const meet = (a: Box, b: Box) => a.x + 0.01 < b.x + b.width && b.x + 0.01 < a.x + a.width && a.y + 0.01 < b.y + b.height && b.y + 0.01 < a.y + a.height;
const boxOf = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });
const around = (all: readonly Box[]): Box => {
  const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
  return { x, y, width: Math.max(...all.map((b) => b.x + b.width)) - x, height: Math.max(...all.map((b) => b.y + b.height)) - y };
};
const bottom = (all: readonly Box[]) => Math.max(0, ...all.map((b) => b.y + b.height));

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
 * another would come to lie over it: then it goes back among the others, or after them when it isn't the kit's. One that
 * lay over another already does so on purpose. `top` is the room each needs over it. Gives back the room of each laid.
 */
function lay(own: readonly SceneNode[], rest: readonly SceneNode[], by: SceneNode | undefined, top: number, cells: (after: readonly SceneNode[]) => Map<string, Box>): Map<string, Box> {
  const all = new Map([...own, ...rest].map((n) => [n.id, n]));
  const over = (n: SceneNode, size: Size = n): Box => ({ x: n.x, y: n.y - top, width: size.width, height: size.height + top });
  const meets = (id: string, box: Box, others: Iterable<readonly [string, Box]>) => [...others].some(([o, other]) => o !== id && meet(box, other));
  // At the size each had, so that one that has grown over another is seen to have.
  const was = [...all].flatMap(([id, n]) => {
    const box = made(n) ? given(n) && over(n, given(n)!) : over(n);
    return box ? [[id, box] as const] : [];
  });
  const meant = new Set(was.filter(([id, box]) => meets(id, box, was)).map(([id]) => id));
  const back = new Set(own.filter((n) => ours(n, by)).map((n) => n.id));
  const after = rest.filter((n) => given(n) && ours(n, by));
  for (;;) {
    const laid = new Map([...cells(after)].filter(([id]) => back.has(id) || after.some((n) => n.id === id)));
    const is = [...all].map(([id, n]) => [id, laid.get(id) ?? over(n)] as const);
    const inWay = is.filter(([id, box]) => !laid.has(id) && !meant.has(id) && meets(id, box, is));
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
  const rowOf = (n: SceneNode) => Math.max(0, THEMES.findIndex((theme) => n.name.split(", ").includes(`Theme=${theme}`)));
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
function arrangeExamples(walk: Walk) {
  const section = walk.tops.get("section/Examples") as SectionNode | undefined;
  if (!section) return;
  const here = (key: string) => {
    const n = walk.tops.get(key);
    return n && n.parent?.id === section.id ? [n] : [];
  };
  const own = THEMES.map((theme) => walk.kit.examples.filter((e) => e.theme === theme).flatMap((e) => here(e.key)));
  const grounds = THEMES.map((theme) => here(`examples/ground/${theme}`)[0] as RectangleNode | undefined);
  const [first, second] = grounds;
  const follows = first && second && (!given(second) || along(second, first));
  THEMES.forEach((theme, i) => {
    const ground = grounds[i];
    if (!ground) return;
    const at = i && follows ? { x: first.x + first.width, y: first.y } : ours(ground) ? { x: EDGE + (i && first ? first.width : 0), y: EDGE } : boxOf(ground);
    const rest = section.children.filter((n) => ![...own.flat(), ...grounds].some((o) => o?.id === n.id) && (!made(n) || keyOf(n).endsWith(`/${theme.toLowerCase()}`)));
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

/** What stands together, as one thing: where it was, and what is in it. */
interface Thing { nodes: SceneNode[]; was: Box | null }

/** What stands in one place: each part with all that stands round it, the examples on their grounds, and the rest one by one. */
function standing(walk: Walk, home: Home): Thing[] {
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
  for (const n of home.children) {
    const id = by(n)?.id ?? left(n) ?? n.id;
    things.set(id, [...(things.get(id) ?? []), n]);
  }
  return [...things.values()].map((nodes) => {
    const boxes = nodes.flatMap((n) => {
      const [at, whole] = [given(n), by(n)];
      if (!at) return made(n) && !["SECTION", "PAGE"].includes(n.type) ? [] : [boxOf(n)];
      const from = whole && given(whole);
      const { width, height } = sized(n) ? n : at;
      // As it stands to what it belongs to, which someone may have moved without it.
      return [{ x: from ? whole.x + at.x - from.x : n.x, y: from ? whole.y + at.y - from.y : n.y, width, height }];
    });
    return { nodes, was: boxes.length ? around(boxes) : null };
  });
}

/**
 * Moves on, right or down, what was beside or under another that has grown and is now in its way. It keeps the room it had,
 * up to what the plugin gives. The rest stay: a person may have put them anywhere.
 */
function makeRoom(home: Home, things: readonly Thing[]) {
  const all = things.map(({ nodes, was }) => {
    const box = around(nodes.map(boxOf));
    return { nodes, was: was ?? box, is: boxOf(box), box };
  });
  // Nothing grows out of its section's top.
  const wall = { x: -Infinity, y: -1, width: Infinity, height: 1 };
  const walls = home.type === "SECTION" ? [{ was: wall, is: wall }] : [];
  // Who was beside whom is asked of where they were, so no two can push each other on. One that moves down can come beside
  // another, so it is gone through again, once for each at most.
  for (let turn = 0, moved = true; moved && turn <= all.length; turn++) {
    moved = false;
    for (const [at, size, side, breadth] of [["x", "width", "y", "height"], ["y", "height", "x", "width"]] as const) {
      for (const o of [...all].sort((a, b) => a.was[at] - b.was[at])) for (const s of [...(at === "y" ? walls : []), ...all]) {
        const gap = o.was[at] - s.was[at] - s.was[size];
        const next = s.is[at] + s.is[size] + Math.min(gap, APART);
        const facing = s.was === wall || (o.is[side] < s.is[side] + s.is[breadth] && s.is[side] < o.is[side] + o.is[breadth]);
        if (o === s || gap < 0 || !facing || next <= o.is[at] + 0.01) continue;
        o.is[at] = next;
        moved = true;
      }
    }
  }
  for (const { nodes, is, box } of all) for (const n of nodes) {
    const [at, dx, dy] = [given(n), is.x - box.x, is.y - box.y];
    if (Math.abs(dx) > 0.01) n.x += dx;
    if (Math.abs(dy) > 0.01) n.y += dy;
    // What was put stays so, wherever it is moved on to. What has grown has its room now, and has not grown again next time.
    if (at) remember(n, { ...(sized(n) ? at : { width: n.width, height: n.height }), x: at.x + dx, y: at.y + dy });
  }
}

/** Puts everything in its place, once all is drawn. It waits for nothing, so that no stop leaves it half done. */
export function layOut(walk: Walk) {
  const sections = SECTIONS.flatMap((name) => (walk.tops.get(`section/${name}`) as SectionNode | undefined) ?? []);
  const parts = walk.kit.components.flatMap((c) => {
    const set = walk.tops.get(c.key) as ComponentSetNode | undefined;
    return set ? [{ c, set }] : [];
  });
  const homes = (all: readonly (BaseNode | null)[]) => [...new Map(all.flatMap((p) => (p?.type === "SECTION" || p?.type === "PAGE" ? [[p.id, p] as const] : []))).values()];
  const round = homes(sections.map((s) => s.parent));
  const inside = homes([...sections, ...parts.map(({ set }) => set.parent)]).filter((home) => !round.some((r) => r.id === home.id));
  const had = new Map([...inside, ...round].map((home) => [home.id, standing(walk, home)]));

  for (const { c, set } of parts) arrange(walk, c, set);
  arrangeExamples(walk);
  placeGroups(walk);
  for (const home of inside) makeRoom(home, had.get(home.id)!);
  for (const s of sections) {
    const fitted = note(s, "fitted") !== "";
    const right = Math.max(320, ...s.children.map((n) => n.x + n.width));
    s.resizeWithoutConstraints(Math.max(right + EDGE, fitted ? s.width : 0), Math.max(bottom(s.children) + EDGE, fitted ? s.height : 0));
    keep(s, "fitted", "yes");
  }
  for (const home of round) makeRoom(home, had.get(home.id)!);
}
