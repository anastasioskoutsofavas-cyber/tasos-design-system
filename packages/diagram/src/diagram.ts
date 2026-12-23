/**
 * The diagram language, as data and geometry. No framework and no CSS here, so the rules can be tested alone, and
 * every framework's Diagram draws from the same numbers.
 *
 * A wide diagram is a board of lanes. Each step is a box placed in its lane at `x`, `w` (px, on a 4px grid);
 * lines run between box edges at right angles, and a label sits beside its line on a paper mask. Below
 * `tokens.diagram.width` of room the same list of steps stacks into one column.
 */
import { tokens } from "@tasos/tokens";

export type Kind = "person" | "agent" | "check" | "tool" | "made";
/** A line either carries the flow, or records it somewhere (dashed). */
export type Join = "flow" | "logged";
/** What a box looks like: white for a step, grey for a person, black lines for the focus, the main colour for the outcome. */
export type Tone = "step" | "person" | "focus" | "outcome";
export type Side = "top" | "right" | "bottom" | "left";

export type Step = {
  name: string;
  kind: Kind;
  /** The kind in words, read out and shown when stacked. Defaults to KIND_WORDS. */
  as?: string;
  /** One or two short lines under the name, shown in the box on a wide board. */
  sub?: string | readonly string[];
  /** The full sentence: shown when the drawing stacks, and always read out. */
  detail?: string;
  /** Where it happens: tags in mono capitals. */
  tools?: string[];
  /** The focus, or the main colour on what it makes: two highlights in a drawing at most. */
  focal?: boolean;
  lane: number;
  /** Left edge and width on the board, in px. */
  x: number;
  w: number;
};

export type Line = {
  from: number;
  to: number;
  kind?: Join;
  /** Arrowheads at both ends: two things kept in step. */
  both?: boolean;
  /** Where the line's vertical part runs, in board px. Set it to keep lines on one box edge apart. */
  x?: number;
  /** When the boxes share no width, the line turns once: across first (default) or down (or up) first. */
  turn?: "across" | "down";
  /** Mono capitals, 14 characters at most, beside the line. */
  label?: string;
  tools?: string[];
  /** Which side of a vertical line the label sits on. */
  side?: "left" | "right";
};

export type DiagramSpec = {
  /** The figure's data-drawing name. */
  name: string;
  title: string;
  /** Named lanes, top to bottom; "\n" breaks a name. Without lanes the rows are unnamed. */
  lanes?: string[];
  /** A dashed frame around the whole board, with this label. */
  frame?: string;
  steps: Step[];
  lines: Line[];
  caption?: string;
  /** The key's words for a dashed line. */
  logged?: string;
};

export const KIND_WORDS: Record<Kind, string> = {
  person: "Person",
  agent: "Agent",
  check: "Check",
  tool: "Tool",
  made: "Outcome",
};

const D = tokens.diagram;
/** Arrow tips stop this far short of the box they point at. */
export const GAP = 2;
/** The first box starts this far right of the lane names. */
export const INSET = 12;
/** The least room between two boxes in one lane. */
export const SPACE = 32;
/** A label sits this far from its line. */
export const LABEL_GAP = 8;
/** The frame's padding plus border. */
export const FRAME = 16;
/** Each line of a second sub-line adds this to a box. */
const SUB_LINE = 20;
const CORNER = 8;
const HEAD_HALF = 3.5;
/** A mono 11px capital with its tracking, measured in Inter's page: 7.33px. */
const CHAR = 7.4;

/**
 * A box's name and sub-line sizes in px (the Diagram part draws them), and its padding a side. JetBrains Mono advances
 * 0.6em a letter. 13 and 12, a step under the page's 14: at 14 and 13 the pipeline's agent lane is wider than the board.
 */
const NAME_PX = 13;
const SUB_PX = 12;
const BOX_PAD = 12;
/** Text width in px for `text` at `px`, in tenths to keep 0.6 × size exact, rounded up. */
const monoWidth = (text: string, px: number) => Math.ceil(([...text].length * 6 * px) / 10);

/** The narrowest a box can be and still hold its name and each sub line on one line each. */
export function minBoxWidth(s: Step): number {
  return Math.max(monoWidth(s.name, NAME_PX), ...subLines(s).map((l) => monoWidth(l, SUB_PX))) + 2 * BOX_PAD;
}

/** A box's bar on the board (the Diagram part draws it): the room its lights and edges take, and its tools' letters. */
const BAR_ROOM = 32 + 8 + 2;
const TOOL_CHAR = 6.2;
/** A dot, its space and the gap before it, between two tools. */
const TOOL_GAP = 2 * TOOL_CHAR + 5.1;

/** The narrowest a box can be and still hold its tools in its bar, in one row. */
export function minBarWidth(s: Step): number {
  if (!s.tools?.length) return 0;
  return Math.ceil(BAR_ROOM + s.tools.reduce((n, t) => n + [...t].length * TOOL_CHAR, 0) + (s.tools.length - 1) * TOOL_GAP);
}

export function tone(s: Step): Tone {
  if (s.focal) return s.kind === "made" ? "outcome" : "focus";
  return s.kind === "person" ? "person" : "step";
}

export const subLines = (s: Step): string[] => (s.sub === undefined ? [] : typeof s.sub === "string" ? [s.sub] : [...s.sub]);
export const hasTags = (spec: Pick<DiagramSpec, "steps">) => spec.steps.some((s) => s.tools?.length);

export type Rect = { x: number; y: number; w: number; h: number };
export type Layout = { width: number; height: number; label: number; lanes: { y: number; h: number }[]; boxes: Rect[] };

/** Where every lane and box sits on the wide board. */
export function layout(spec: DiagramSpec): Layout {
  const label = spec.lanes ? D.lane : 0;
  const count = spec.lanes?.length ?? Math.max(0, ...spec.steps.map((s) => s.lane + 1));
  // Every box is a small window: its title bar, holding its tools if it has any, takes the tag row's place.
  const base = D.box + D.tags;
  const heights = spec.steps.map((s) => base + Math.max(0, subLines(s).length - 1) * SUB_LINE);
  const lanes: Layout["lanes"] = [];
  let y = 0;
  for (let i = 0; i < count; i++) {
    const h = Math.max(base, ...spec.steps.flatMap((s, k) => (s.lane === i ? [heights[k]] : []))) + 2 * D.pad;
    lanes.push({ y, h });
    y += h;
  }
  const boxes = spec.steps.map((s, k) => {
    const lane = lanes[s.lane] ?? { y: 0, h: base + 2 * D.pad };
    return { x: s.x, y: lane.y + (lane.h - heights[k]) / 2, w: s.w, h: heights[k] };
  });
  const width = spec.lanes ? D.width - (spec.frame ? 2 * FRAME : 0) : Math.max(0, ...spec.steps.map((s) => s.x + s.w));
  return { width, height: y, label, lanes, boxes };
}

type Pt = [number, number];
/** Where a line meets a box: its side, and how far along it (x on the top or bottom, y on a side). */
export type End = { side: Side; at: number };
export type Route = { points: Pt[]; d: string; heads: string[]; ends: [End, End] };

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
const cx = (r: Rect) => r.x + r.w / 2;
const cy = (r: Rect) => r.y + r.h / 2;

function rounded(pts: Pt[]): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, prev, next] = [pts[i], pts[i - 1], pts[i + 1]];
    const r = Math.min(CORNER, Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 2, Math.hypot(next[0] - p[0], next[1] - p[1]) / 2);
    const u = [sign(p[0] - prev[0]), sign(p[1] - prev[1])];
    const v = [sign(next[0] - p[0]), sign(next[1] - p[1])];
    d += ` L${p[0] - u[0] * r} ${p[1] - u[1] * r} Q${p[0]} ${p[1]} ${p[0] + v[0] * r} ${p[1] + v[1] * r}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last[0]} ${last[1]}`;
}

/** An arrowhead pointing along (ux, uy) with its tip at `tip`, and the point its line should stop at. */
function head(tip: Pt, ux: number, uy: number): { path: string; base: Pt } {
  const base: Pt = [tip[0] - ux * D.arrow, tip[1] - uy * D.arrow];
  const [px, py] = [-uy * HEAD_HALF, ux * HEAD_HALF];
  return { path: `M${tip[0]} ${tip[1]} L${base[0] + px} ${base[1] + py} L${base[0] - px} ${base[1] - py} Z`, base };
}

/**
 * An orthogonal route from the edge of one box to 2px short of the other's. Straight where the two boxes
 * share width (or along a lane), else one turn: across first, or down first.
 */
export function route(spec: DiagramSpec, line: Line, L: Layout = layout(spec)): Route {
  const [a, b] = [L.boxes[line.from], L.boxes[line.to]];
  const [A, B] = [spec.steps[line.from], spec.steps[line.to]];
  const inside = (x: number, r: Rect) => x >= r.x + 8 && x <= r.x + r.w - 8;
  let pts: Pt[];
  if (A.lane === B.lane) {
    const right = cx(b) > cx(a);
    pts = [
      [right ? a.x + a.w : a.x, cy(a)],
      [right ? b.x - GAP : b.x + b.w + GAP, cy(a)],
    ];
  } else {
    const down = B.lane > A.lane;
    const [aEdge, bEdge] = [down ? a.y + a.h : a.y, down ? b.y - GAP : b.y + b.h + GAP];
    const [lo, hi] = [Math.max(a.x, b.x) + 8, Math.min(a.x + a.w, b.x + b.w) - 8];
    const straight = line.x !== undefined ? inside(line.x, a) && inside(line.x, b) : lo <= hi;
    if (straight) {
      const x = line.x ?? (lo + hi) / 2;
      pts = [
        [x, aEdge],
        [x, bEdge],
      ];
    } else if (line.turn === "down") {
      const x = line.x ?? cx(a);
      const right = cx(b) > x;
      pts = [
        [x, aEdge],
        [x, cy(b)],
        [right ? b.x - GAP : b.x + b.w + GAP, cy(b)],
      ];
    } else {
      const x = line.x ?? cx(b);
      const right = x > cx(a);
      pts = [
        [right ? a.x + a.w : a.x, cy(a)],
        [x, cy(a)],
        [x, bEdge],
      ];
    }
  }

  const dir = (p: Pt, q: Pt) => [sign(q[0] - p[0]), sign(q[1] - p[1])] as const;
  const out = dir(pts[0], pts[1]);
  const end = dir(pts[pts.length - 2], pts[pts.length - 1]);
  const sideOf = (ux: number, uy: number): Side => (ux > 0 ? "right" : ux < 0 ? "left" : uy > 0 ? "bottom" : "top");
  const along = (s: Side, p: Pt) => (s === "top" || s === "bottom" ? p[0] : p[1]);
  const s0 = sideOf(out[0], out[1]);
  const s1 = sideOf(-end[0], -end[1]);
  const ends: [End, End] = [
    { side: s0, at: along(s0, pts[0]) },
    { side: s1, at: along(s1, pts[pts.length - 1]) },
  ];

  const tipHead = head(pts[pts.length - 1], end[0], end[1]);
  const drawn = [...pts.slice(0, -1), tipHead.base];
  const heads = [tipHead.path];
  if (line.both) {
    const start: Pt = [pts[0][0] + out[0] * GAP, pts[0][1] + out[1] * GAP];
    const startHead = head(start, -out[0], -out[1]);
    drawn[0] = startHead.base;
    heads.unshift(startHead.path);
  }
  return { points: pts, d: rounded(drawn), heads, ends };
}

/** How big a line's label is: its words on a mask, and a tag for each tool. */
export function labelSize(line: Pick<Line, "label" | "tools">): { w: number; h: number } {
  const words = (line.label?.length ?? 0) * CHAR + 8;
  const tags = (line.tools ?? []).reduce((n, t) => n + 4 + t.length * CHAR + 12, 0);
  return { w: Math.ceil(words + tags), h: line.tools?.length ? 18 : 16 };
}

/** Where a line's label sits on the board: 8px beside its longest vertical part, or 8px above a line along a lane. */
export function labelBox(spec: DiagramSpec, line: Line, L: Layout = layout(spec)): (Rect & { side: "left" | "right" | "above" }) | undefined {
  if (!line.label) return undefined;
  const r = route(spec, line, L);
  const { w, h } = labelSize(line);
  const pts = r.points.map((p) => [...p] as Pt);
  // Measure to the box edge, not to the arrow tip 2px short of it.
  const [q0, q1] = [pts[pts.length - 2], pts[pts.length - 1]];
  q1[0] += sign(q1[0] - q0[0]) * GAP;
  q1[1] += sign(q1[1] - q0[1]) * GAP;
  const segs = pts.slice(1).map((q, i) => [pts[i], q] as [Pt, Pt]);
  const length = ([p, q]: [Pt, Pt]) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]);
  const vertical = segs.filter(([p, q]) => p[0] === q[0]).sort((s, t) => length(t) - length(s))[0];
  if (vertical) {
    const [p, q] = vertical;
    const mid = (p[1] + q[1]) / 2;
    const side = line.side ?? "right";
    return { x: side === "left" ? p[0] - LABEL_GAP - w : p[0] + LABEL_GAP, y: mid - h / 2, w, h, side };
  }
  const [p, q] = segs[0];
  return { x: (p[0] + q[0]) / 2 - w / 2, y: p[1] - LABEL_GAP - h, w, h, side: "above" };
}

/**
 * Where a line's words sit, measured from the corner of the box of the step that carries them (`step`, its place in the list): how far down
 * and how tall, and across by their left edge, their middle (`above` a line), or, left of a line, how far their right
 * edge is from the box's own. Nothing for a line with no words.
 */
export type LabelPlace = { y: number; h: number } & ({ side: "right" | "above"; x: number } | { side: "left"; right: number });
export function labelPlace(spec: DiagramSpec, line: Line, step: number, L: Layout = layout(spec)): LabelPlace | undefined {
  const r = labelBox(spec, line, L);
  if (!r) return undefined;
  const box = L.boxes[step];
  const at = { y: r.y - box.y, h: r.h };
  if (r.side === "left") return { ...at, side: "left", right: box.x + box.w - (r.x + r.w) };
  return { ...at, side: r.side, x: (r.side === "above" ? r.x + r.w / 2 : r.x) - box.x };
}

/** How each step joins the one before it when the diagram stacks: the line between them, or none. */
export function joins(spec: DiagramSpec): (Join | "none" | undefined)[] {
  return spec.steps.map((_, i) => {
    if (i === 0) return undefined;
    const l = spec.lines.find((x) => x.from === i - 1 && x.to === i);
    return l ? (l.kind ?? "flow") : "none";
  });
}

/**
 * Which step carries each line's words when the drawing stacks: the line into a step from the one before
 * ("join"), a line from further up ("into"), or a line back up ("out", carried by where it starts).
 */
export type Note = { line: Line; place: "join" | "into" | "out" };
export function notes(spec: DiagramSpec): Note[][] {
  const out: Note[][] = spec.steps.map(() => []);
  for (const line of spec.lines) {
    if (line.from === line.to - 1) {
      if (line.label) out[line.to].push({ line, place: "join" });
    } else if (line.from < line.to) out[line.to].push({ line, place: "into" });
    else out[line.from].push({ line, place: "out" });
  }
  return out;
}

/**
 * Where a line leads, in the words the step that carries it says: "from Writer", "to Page", or "both ways with Page".
 * Nothing for a line between neighbours, which the stacked steps draw.
 */
export function leads(spec: Pick<DiagramSpec, "steps">, line: Line, place: Note["place"]): string | undefined {
  if (place === "join") return undefined;
  const other = spec.steps[place === "out" ? line.to : line.from].name;
  if (line.both) return `both ways with ${other}`;
  return place === "out" ? `to ${other}` : `from ${other}`;
}

/** A list with something in it, or nothing: an empty one would be drawn as an empty list. */
export const some = <T>(list: readonly T[] | undefined) => (list?.length ? list : undefined);

type Seg = [Pt, Pt];
const overlaps = (r: Rect, s: Rect, by = 0) =>
  Math.min(r.x + r.w, s.x + s.w) - Math.max(r.x, s.x) > -by && Math.min(r.y + r.h, s.y + s.h) - Math.max(r.y, s.y) > -by;
const crosses = ([p, q]: Seg, r: Rect, by = 0) =>
  Math.max(p[0], q[0]) > r.x - by && Math.min(p[0], q[0]) < r.x + r.w + by && Math.max(p[1], q[1]) > r.y - by && Math.min(p[1], q[1]) < r.y + r.h + by;

/** Every rule of the language that data alone can break. An empty list means the diagram keeps them all. */
export function checkRules(spec: DiagramSpec): string[] {
  const problems: string[] = [];
  const L = layout(spec);
  const { steps, lines } = spec;
  /** The most a board can be: with no lanes it is as wide as its boxes, which the window must still hold. */
  const room = D.width - (spec.frame ? 2 * FRAME : 0);
  if (steps.length > 9) problems.push("more than nine boxes");
  if (lines.length > 12) problems.push("more than twelve lines");
  if (steps.filter((s) => s.focal).length > 2) problems.push("more than two highlights");
  // A step is found by its name in the key and in the rules' own words: two with one name can't be told apart.
  for (const name of new Set(steps.map((s) => s.name))) {
    if (steps.filter((s) => s.name === name).length > 1) problems.push(`two steps named ${name}`);
  }

  steps.forEach((s, i) => {
    if (s.lane < 0 || s.lane >= L.lanes.length) problems.push(`${s.name} is in no lane`);
    if (s.x % 4 || s.w % 4) problems.push(`${s.name} is off the 4px grid`);
    if (s.x < 0 || s.x + s.w > room) problems.push(`${s.name} runs past the board`);
    if (s.w < minBoxWidth(s)) problems.push(`${s.name} is wider than its box`);
    if (s.w < minBarWidth(s)) problems.push(`${s.name}'s tools are wider than its box`);
    if (spec.lanes && s.x < L.label + INSET) problems.push(`${s.name} sits in the lane names`);
    for (let j = i + 1; j < steps.length; j++) {
      const t = steps[j];
      if (t.lane === s.lane && Math.max(s.x, t.x) - Math.min(s.x + s.w, t.x + t.w) < SPACE) {
        problems.push(`${s.name} and ${t.name} are closer than ${SPACE}px`);
      }
    }
  });

  const ends: { step: number; end: End }[] = [];
  const segs: { line: string; seg: Seg; i: number }[] = [];
  const name = (l: Line) => `the line from ${steps[l.from].name} to ${steps[l.to].name}`;
  const valid = lines.filter((l) => {
    const ok = Boolean(steps[l.from] && steps[l.to]) && l.from !== l.to;
    if (!ok) problems.push(`a line from ${l.from} to ${l.to} does not join two steps`);
    return ok;
  });
  valid.forEach((l, i) => {
    const r = route(spec, l, L);
    if (!r.points.slice(1).every(([x, y], k) => x === r.points[k][0] || y === r.points[k][1])) problems.push(`${name(l)} is not orthogonal`);
    if (l.label !== undefined && l.label.length > 14) problems.push(`label ${l.label} is over 14 characters`);
    if (l.tools?.length && !l.label) problems.push(`${name(l)} has tools and no label, so its tools are not shown`);
    const lineSegs = r.points.slice(1).map((q, k) => [r.points[k], q] as Seg);
    for (const seg of lineSegs) segs.push({ line: name(l), seg, i });
    steps.forEach((s, k) => {
      if (k === l.from || k === l.to) return;
      if (lineSegs.some((seg) => crosses(seg, L.boxes[k], 4))) problems.push(`${name(l)} runs behind ${s.name}`);
    });
    r.ends.forEach((end, k) => {
      const step = k === 0 ? l.from : l.to;
      const box = L.boxes[step];
      const [lo, hi] = end.side === "top" || end.side === "bottom" ? [box.x, box.x + box.w] : [box.y, box.y + box.h];
      if (end.at < lo + 8 || end.at > hi - 8) problems.push(`${name(l)} meets ${steps[step].name} at a corner`);
      ends.push({ step, end });
    });
  });

  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const [e, f] = [ends[i], ends[j]];
      if (e.step === f.step && e.end.side === f.end.side && Math.abs(e.end.at - f.end.at) < 12) {
        problems.push(`two lines meet the ${e.end.side} of ${steps[e.step].name} closer than 12px`);
      }
    }
  }

  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [s, t] = [segs[i], segs[j]];
      if (s.i === t.i) continue;
      const along = (k: 0 | 1) =>
        s.seg[0][k] === s.seg[1][k] &&
        t.seg[0][k] === t.seg[1][k] &&
        Math.abs(s.seg[0][k] - t.seg[0][k]) < 4 &&
        Math.min(Math.max(s.seg[0][1 - k], s.seg[1][1 - k]), Math.max(t.seg[0][1 - k], t.seg[1][1 - k])) >
          Math.max(Math.min(s.seg[0][1 - k], s.seg[1][1 - k]), Math.min(t.seg[0][1 - k], t.seg[1][1 - k]));
      if (along(0) || along(1)) problems.push(`${s.line} runs along ${t.line}`);
    }
  }

  const labels = valid.flatMap((l, i) => {
    const box = labelBox(spec, l, L);
    return box ? [{ l, i, box }] : [];
  });
  for (const { l, i, box } of labels) {
    if (box.x < 0 || box.y < 0 || box.x + box.w > L.width || box.y + box.h > L.height) problems.push(`label ${l.label} leaves the board`);
    steps.forEach((s, k) => {
      if (overlaps(box, L.boxes[k], 4)) problems.push(`label ${l.label} covers ${s.name}`);
    });
    for (const { line, seg, i: j } of segs) if (j !== i && crosses(seg, box)) problems.push(`label ${l.label} covers ${line}`);
  }
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (overlaps(labels[i].box, labels[j].box, 4)) problems.push(`labels ${labels[i].l.label} and ${labels[j].l.label} overlap`);
    }
  }
  return [...new Set(problems)];
}

/** One entry of a drawing's key: a mark and its words, as the Legend part draws them. */
export type KeyItem = { mark: Tone | "flow" | "logged" | "both"; text: string } | { mark: "tag"; tag: string; text: string };

/**
 * A drawing's key: only the marks it uses, in one order: the box tones (the focus by its steps' names), a tag when a
 * step or a line says where it happens, the flow, the logged line (by the drawing's own word for it), both ways.
 */
export function keyOf(spec: Pick<DiagramSpec, "steps" | "lines" | "logged">): KeyItem[] {
  const tones = new Set(spec.steps.map(tone));
  const focus = spec.steps.filter((st) => tone(st) === "focus").map((st) => st.name);
  const words: [Tone, string][] = [
    ["step", "A step"],
    ["person", "A person"],
    ["focus", focus.join(", ")],
    ["outcome", "What it makes"],
  ];
  const items: KeyItem[] = words.filter(([t]) => tones.has(t)).map(([t, w]) => ({ mark: t, text: w }));
  if (hasTags(spec) || spec.lines.some((l) => l.tools?.length)) items.push({ mark: "tag", tag: "Tool", text: "Where it happens" });
  if (spec.lines.some((l) => (l.kind ?? "flow") === "flow" && !l.both)) items.push({ mark: "flow", text: "The flow" });
  if (spec.lines.some((l) => l.kind === "logged")) items.push({ mark: "logged", text: spec.logged ?? "Logged" });
  if (spec.lines.some((l) => l.both)) items.push({ mark: "both", text: "Both ways" });
  return items;
}

/** Words on or beside a line, as a step shows them: where they sit on the board, and where the line leads. */
export type DrawnLabel = {
  part: "diagram-label" | "diagram-note";
  place: Note["place"];
  side?: LabelPlace["side"];
  /** Its place on the board, as custom properties. */
  at: Record<string, string>;
  word?: string;
  /** Read where the steps stack: "to Page", "from Writer". */
  from?: string;
  tools?: readonly string[];
};

/** Everything a drawing draws, worked out: a framework only has to write it down. */
export type Drawing = {
  /** The board's size, as custom properties, and as its lines' own. */
  size: Record<string, string>;
  box: string;
  rules: { d: string; outer: boolean }[];
  lanes: { name: string; at: Record<string, string> }[];
  wires: { from: number; to: number; join: Join; both: boolean; d: string; heads: string[] }[];
  steps: {
    name: string;
    kind: Kind;
    /** Its kind in words. */
    word: string;
    tone: Tone;
    subs: string[];
    detail?: string;
    tools?: readonly string[];
    join?: Join | "none";
    out?: Join | "none";
    both: boolean;
    place: Record<string, string>;
    /** The words of the line into it, drawn before its box; and the words its box holds. */
    before: DrawnLabel[];
    inside: DrawnLabel[];
  }[];
  /** Any step names its tools. */
  tags: boolean;
  key: KeyItem[];
};

const px = (n: number) => `${n}px`;
const drawn = new WeakMap<DiagramSpec, Drawing>();

/** The drawing of a spec, worked out once and kept with it: a spec that changes is a new object. */
export function drawing(spec: DiagramSpec): Drawing {
  const kept = drawn.get(spec);
  if (kept) return kept;
  const { steps, lines } = spec;
  const L = layout(spec);
  const join = joins(spec);
  const owned = notes(spec);
  const across = spec.lanes ? [0, ...L.lanes.map((l) => l.y + l.h)] : [];
  const labels = (step: number, place: Note["place"]): DrawnLabel[] =>
    owned[step]
      .filter((n) => n.place === place)
      .map(({ line }) => {
        const at = labelPlace(spec, line, step, L);
        const end = leads(spec, line, place);
        return {
          part: line.label ? "diagram-label" : "diagram-note",
          place,
          side: at?.side,
          at: at
            ? { "--ly": px(at.y), "--lh": px(at.h), ...(at.side === "left" ? { "--lr": px(at.right) } : { "--lx": px(at.x) }) }
            : {},
          word: line.label,
          from: end && `${line.label ? ", " : ""}${end}`,
          tools: some(line.tools),
        };
      });
  const made: Drawing = {
    size: { "--w": px(L.width), "--h": px(L.height) },
    box: `0 0 ${L.width} ${L.height}`,
    rules: [
      ...across.map((y, i) => ({ d: `M0 ${y}H${L.width}`, outer: i === 0 || i === across.length - 1 })),
      ...(spec.lanes ? [{ d: `M${L.label} 0V${L.height}`, outer: true }] : []),
    ],
    lanes: (spec.lanes ?? []).map((name, i) => ({ name, at: { "--y": px(L.lanes[i].y), "--lh": px(L.lanes[i].h) } })),
    wires: lines.map((l) => {
      const { d, heads } = route(spec, l, L);
      return { from: l.from, to: l.to, join: l.kind ?? "flow", both: !!l.both, d, heads };
    }),
    steps: steps.map((st, i) => {
      const b = L.boxes[i];
      return {
        name: st.name,
        kind: st.kind,
        word: st.as ?? KIND_WORDS[st.kind],
        tone: tone(st),
        subs: subLines(st),
        detail: st.detail,
        tools: some(st.tools),
        join: join[i],
        out: join[i + 1],
        both: lines.some((l) => l.from === i - 1 && l.to === i && l.both),
        place: { "--x": px(b.x), "--y": px(b.y), "--bw": px(b.w), "--bh": px(b.h) },
        before: labels(i, "join"),
        inside: [...labels(i, "into"), ...labels(i, "out")],
      };
    }),
    tags: !!hasTags(spec),
    key: keyOf(spec),
  };
  drawn.set(spec, made);
  return made;
}
