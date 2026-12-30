/*
 * A head's shape in depth, over its grid. Given (Shape), each of the head's cells says how far it stands in front of the
 * axis the head turns about, the body keeps still behind it, and what the head hides at rest is there to be uncovered:
 * the neck, which is given too, and the side of the head, which no picture from the front has and is made here.
 * Without one it is guessed from the grid alone: each row's span gives the head's width there, each cell's depth is an
 * ellipse across its row (curving back at the crown and the chin) plus a little relief from the face's light and dark,
 * and the turn fades out below the neck. Either way the cells become the corners of one surface (Surface), for
 * turn.ts to pose. Pure: no DOM, tested on its own.
 */
import type { Grid, Shape } from "./types.js";

/** A glyph's width over its line height, as the portrait draws them: depth is counted in glyph widths. */
export const CELL_ASPECT = 0.62;

const DEPTH = 1.25; // how round a guessed head is: its depth at the middle, as a share of its half width
const RELIEF = 3.5; // how far, in glyph widths, a guessed face's darks (eye sockets, under the nose) sit back
const NECK = 10; // the rows below a guessed neck over which the turn fades out
// The side of a head given its shape, as shares of the head's height and half width:
const WIDEST = 0.36; // where its outline is widest: over the ears
const JAW = 0.8; // where it meets the jaw
const BULGE = 0.06; // how much farther out it is than the picture's own, at its widest
const DEEPEST = 0.4; // how far behind the axis it may go, and less at the crown: it stays round, and in the picture, looking down
const RIM = 0.08; // the light it fades to at its edge
const SECOND = 0.85; // how far the letter beside the outermost one counts as its tip
const CORNER = 0.72; // the row of the jaw's corner, as a share of the head's rows
const UNDER = 24; // how far back the jaw's underside is seen, in letters
const SHADE = 0.75; // and how dark it is, at least
const CROWN = 6; // and the rows at its top that go right across, from side to side
const SMALLEST = 6; // the fewest rows of a head that is given a side
// A hollow: what near a letter stands in front of it, as the nose does of the lip under it.
const HOLLOW = 0.16; // how far round it that is looked for, as a share of the head's width
const HOLLOW_PARTS = 4; // the pauses it takes to work them out, and one
const GENTLE = 0.2; // a slope no steeper than this, in depth to a column, overhangs nothing
const ABOVE = 0.8; // how much more what is above it counts, and less what is below: light comes from above
const LIT = 0.35; // how much of it counts where the picture is light,
const SHADED = 1.3; // and how much more where it is dark: a hollow in shadow is a deep one
const SINK = 12; // how much farther back it makes a letter count, for what overhangs it on average, and
const DEEP = 0.7; // the farthest: this share of the letter's own way to the head's back
// A body's depth, which no shape says: from its middle out to its ends, as shares of the way from the head's back to its front.
const BODY = [0.15, -0.35];

/** How far the head turns left and right, at most (radians): turn.ts turns it, and its side is made to look right there. */
export const TURN = (15 * Math.PI) / 180;

/**
 * The surface a head is drawn from: a corner at the middle of each of its cells, with that cell's strength, and a ring
 * of corners one cell outside them that cover nothing, so its outline fades over a cell; triangles between them.
 */
export type Surface = {
  /** Per corner: its column and row, its depth in glyph widths, its strength, and how much it covers: 1, or 0 on the ring. */
  col: Float32Array;
  row: Float32Array;
  z: Float32Array;
  b: Float32Array;
  cover: Float32Array;
  /** Per corner, how much farther back than it is a letter there counts for the lens (lens.ts): more, the deeper its hollow. */
  inset?: Float32Array;
  /** Three corners a triangle. */
  tris: Int32Array;
  /** How thin a corner is, where hair ends in pale tips: 1 at the outline to 0 two cells in; at the left, the right, the top. */
  thin?: [Float32Array, Float32Array, Float32Array];
  /** Corners drawn one cell to the left (-1) or right (1) of the corner before them, wherever that one is; 0 for the rest. */
  beside?: Int8Array;
  /** Seen only where something is drawn already, as a shadow is. */
  on?: boolean;
};

export type TurnModel = {
  rows: number;
  cols: number;
  /** The first and last rows with letters, and the neck: the narrowest row in the lower part. */
  top: number;
  neck: number;
  bottom: number;
  /** The grid's strength per cell (row * cols + col); 0 where it's empty, or a face cell at no strength. */
  b: Float32Array;
  /** 1 for the face's cells (every cell the grid holds a letter in, at any strength). */
  inFace: Uint8Array;
  /** The face's cells in reading order. */
  face: Int32Array;
  /** What keeps still behind the head: the body and what the head hides, per cell; -1 where there is nothing. */
  behind: Float32Array;
  /** How far in front of the head's axis what keeps still is, per cell, in glyph widths. */
  far: Float32Array;
  head: Surface;
  /** The side of the head, behind its outline, where its shape is given: out of sight at rest. */
  side?: Surface;
  under?: Surface; // the underside of its jaw, behind it until it turns
  /** Per row: the share of the turn and the tilt it takes: 1 for the head, 0 for the shoulders. */
  share: Float32Array;
  /** The head's middle: the column it turns about and the row it nods about. */
  cx: number;
  cy: number;
  /** One over how far from the axis the picture was taken, in glyph widths: 0 from far away. */
  close: number;
};

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** The cells round a cell, itself among them, up to `up` rows and `side` columns away. */
function around(i: number, R: number, C: number, up: number, side: number, each: (j: number) => void) {
  const r = Math.floor(i / C);
  const c = i % C;
  for (let q = Math.max(0, r - up); q <= Math.min(R - 1, r + up); q++)
    for (let p = Math.max(0, c - side); p <= Math.min(C - 1, c + side); p++) each(q * C + p);
}

/**
 * How deep a hollow each of the head's cells lies in, as how much farther back than it is it counts for the lens: under
 * the nose and beside it, in the eyes, under the lip. A dark letter that nothing overhangs, as an eyebrow's, is in none.
 * It is the longest part of the head to work out, so it pauses on the way.
 */
function* hollows(R: number, C: number, isHead: Uint8Array, b: Float32Array, z: Float32Array, back: number): Generator<void, Float32Array> {
  const out = new Float32Array(R * C);
  let [first, last] = [C, 0];
  for (let i = 0; i < R * C; i++) if (isHead[i]) [first, last] = [Math.min(first, i % C), Math.max(last, i % C)];
  const reach = (last - first + 1) * HOLLOW;
  // Each place round a letter: its row and column from it, how gentle a slope to it may be, and how much it counts.
  const near: [number, number, number, number][] = [];
  let all = 0;
  for (let q = -Math.floor(reach * CELL_ASPECT); q <= reach * CELL_ASPECT; q++)
    for (let p = -Math.floor(reach); p <= reach; p++) {
      const far = Math.hypot(p, q / CELL_ASPECT);
      if (!far || far > reach) continue;
      const counts = (1 - far / reach) * (1 - (ABOVE * q) / CELL_ASPECT / far);
      near.push([q, p, GENTLE * far, counts]);
      all += counts;
    }
  const part = C * Math.ceil(R / HOLLOW_PARTS);
  for (let i = 0; i < R * C; i++) {
    if (i && i % part === 0) yield;
    if (!isHead[i]) continue;
    const [r, c] = [Math.floor(i / C), i % C];
    let over = 0;
    for (const [q, p, gentle, counts] of near) {
      if (r + q < 0 || r + q >= R || c + p < 0 || c + p >= C) continue;
      const j = i + q * C + p;
      if (isHead[j] && z[j] - z[i] > gentle) over += (z[j] - z[i] - gentle) * counts;
    }
    if (over) out[i] = Math.min((SINK * over * (LIT + SHADED * b[i])) / all, DEEP * Math.max(0, z[i] - back));
  }
  return out;
}

/** The surface over the cells `isHead` marks, with their strengths and depths; `cx` is the middle column. */
function surface(R: number, C: number, isHead: Uint8Array, b: Float32Array, z: Float32Array, cx: number): Surface {
  const corner = new Int32Array(R * C).fill(-1);
  const col: number[] = [];
  const row: number[] = [];
  const depth: number[] = [];
  const strength: number[] = [];
  const cover: number[] = [];
  const thin: [number[], number[], number[]] = [[], [], []];
  // Whether there is no head at a cell, or `up` rows above it and `across` columns to its right.
  const empty = (i: number, up: number, across: number) => {
    const c = (i % C) + across;
    return !isHead[i] || i < up * C || c < 0 || c >= C || !isHead[i - up * C + across];
  };
  const near = (i: number, ...ways: [number, number][]) => ways.some(([up, across]) => empty(i, up, across));
  /** How near a letter is to the left outline (0), the right one (1) or the crown (2). An outline runs on the diagonal
   *  too: the crown's, which is as much the head's side as its top. It ends halfway down: a step in the jaw is no crown. */
  const middle = Math.floor((isHead.indexOf(1) + isHead.lastIndexOf(1)) / 2 / C);
  const tip = (i: number, k: number) => {
    const side = k ? 1 : -1;
    if (k === 2 && i >= middle * C) return 0;
    if (k === 2) return near(i, [1, 0], [1, -1], [1, 1]) ? 1 : near(i, [2, 0], [2, -1], [2, 1], [1, -2], [1, 2]) ? SECOND : 0;
    return near(i, [0, side], [1, side]) ? 1 : near(i, [0, 2 * side], [1, 2 * side]) ? SECOND : 0;
  };
  for (let i = 0; i < R * C; i++) {
    let n = 0;
    let sb = 0;
    let sz = 0;
    if (isHead[i]) [n, sb, sz] = [1, b[i], z[i]];
    else
      around(i, R, C, 1, 1, (j) => {
        if (!isHead[j]) return;
        n++;
        sb += b[j];
        sz += z[j];
      });
    if (!n) continue;
    corner[i] = col.length;
    col.push(i % C);
    row.push(Math.floor(i / C));
    depth.push(sz / n);
    strength.push(sb / n);
    cover.push(isHead[i]);
    // A corner outside the head is as thin as the letters beside it are: past the right outline nothing is a left tip.
    for (const k of [0, 1, 2]) {
      let t = isHead[i] ? tip(i, k) : 0;
      if (!isHead[i]) around(i, R, C, 1, 1, (j) => isHead[j] && (t = Math.max(t, tip(j, k))));
      thin[k].push(t);
    }
  }
  const tris: number[] = [];
  for (let r = 0; r < R - 1; r++)
    for (let c = 0; c < C - 1; c++) {
      const [p, q, s, t] = [r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1].map((i) => corner[i]);
      if (p < 0 || q < 0 || s < 0 || t < 0 || !(cover[p] || cover[q] || cover[s] || cover[t])) continue;
      // Folded along the pair of corners that are nearer each other in depth, or, where both are as near, one way on the
      // left of the middle and the other on its right: so a face bends alike on both its sides.
      const fold = Math.abs(depth[p] - depth[t]) - Math.abs(depth[q] - depth[s]);
      if (Math.abs(fold) > 1e-4 ? fold < 0 : c + 0.5 < cx) tris.push(p, q, t, p, t, s);
      else tris.push(p, q, s, q, t, s);
    }
  const f = (a: number[]) => Float32Array.from(a);
  return { col: f(col), row: f(row), z: f(depth), b: f(strength), cover: f(cover), tris: Int32Array.from(tris), thin: [f(thin[0]), f(thin[1]), f(thin[2])] };
}

/**
 * The side of the head: from each row's outline back, and closed there, so what the turn brings round is there to be
 * seen. The picture has none of it, so it is made: as deep as it takes to give the head, turned all the way, one round
 * outline from the crown over the ears to the jaw. It starts in the light beside the outline and fades to its edge.
 * Ears stand out from the outline, which goes behind them.
 */
function sideOf(R: number, C: number, isHead: Uint8Array, b: Float32Array, z: Float32Array, cx: number, close: number): Surface {
  const span = (r: number, side: number) => {
    let c = side < 0 ? 0 : C - 1;
    while (c >= 0 && c < C && !isHead[r * C + c]) c -= side;
    return c;
  };
  const rows = [...Array(R).keys()].filter((r) => span(r, -1) < C);
  const [col, row, depth, strength, cover, beside, tris]: number[][] = [[], [], [], [], [], [], []];
  const n = rows.length;
  const reach = Math.round(n / 7); // half of what stands out no taller than an ear
  const top = rows[0] > 0 ? -1 : 0;
  const widest = Math.round(n * WIDEST);
  const jaw = Math.min(n - 1, Math.round(n * JAW));
  const near = (q: number, each: (p: number) => void, by: number) => {
    for (let p = Math.max(0, q - by); p <= Math.min(n - 1, q + by); p++) each(p);
  };
  const [cs, sn] = [Math.cos(TURN), Math.sin(TURN)];
  // How far out a point of the outline, `w` out and `d` deep, is once the head has turned its side to the camera.
  const turned = (w: number, d: number) => {
    const own = w * (1 - d * close);
    return (own * cs - d * sn) / (1 - (own * sn + d * cs) * close);
  };
  const sides = [-1, 1].map((side) => {
    // How far out each row goes, but for what stands out over few rows: the least of its neighbours', then the most of those.
    const out = rows.map((r) => side * (span(r, side) - cx));
    const pick = (list: number[], best: (...v: number[]) => number) =>
      list.map((v, q) => {
        near(q, (p) => (v = best(v, list[p])), reach);
        return v;
      });
    const skull = pick(pick(out, Math.min), Math.max);
    const at = (q: number) => rows[q] * C + Math.round(cx + side * skull[q]);
    const front = rows.map((_, q) => (isHead[at(q)] ? z[at(q)] : 0));
    // The light beside the outline, inside its pale tips: the middle one of its neighbours', so a brow's end is no part of it.
    const light = rows.map((_, q) => {
      const lit: number[] = [];
      near(q, (p) => [2, 3, 4].forEach((i) => isHead[at(p) - side * i] && lit.push(b[at(p) - side * i])), 6);
      return lit.sort((x, y) => x - y)[lit.length >> 1] ?? RIM;
    });
    return { side, skull, front, light };
  });
  for (const { side, skull, front, light: lit } of sides) {
    // The turned head's outline: half an ellipse from the crown to the widest row, then in to where the jaw will be.
    const most = Math.max(...skull.slice(0, jaw)) * (1 + BULGE);
    const chin = turned(skull[jaw], front[jaw]);
    const egg = (q: number) =>
      q <= widest
        ? most * Math.sqrt(1 - ((widest - q) / (widest + 0.7)) ** 2)
        : chin + (most - chin) * (1 - ((q - widest) / (jaw - widest)) ** 2.5);
    // A row more on top, which covers nothing: the crown fades up into it.
    for (let line = top; line <= jaw; line++) {
      const q = Math.max(0, line);
      const from = col.length;
      const edge = cx + side * skull[q];
      // Toward the jaw it fades: the dark under the jaw is the jaw's own, and goes no farther than it.
      const beard = clamp((q - widest) / (jaw - widest), 0, 1) ** 2;
      const light = lit[q] * (1 - beard) + RIM * beard;
      // Where it starts from the middle, the two sides start as one: in the light, and as deep, as halfway between them.
      const both = (own: "front" | "light") => (sides[0][own][q] + sides[1][own][q]) / 2;
      const [under, start] = q < CROWN ? [both("front"), both("light")] : [front[q], light];
      // The deeper, the farther out: halved down to a hundredth of a letter. Never so thin that its back comes to the front.
      let [back, shallow] = [-DEEPEST * most * Math.min(1, 0.3 + q / (0.15 * n)), front[q] - 2];
      while (shallow - back > 0.01) {
        const d = (back + shallow) / 2;
        if (turned(skull[q], d) > egg(q)) back = d;
        else shallow = d;
      }
      // From under the face's edge (at the crown, from the middle) to the outline, back in two steps, and a cell more
      // that covers nothing.
      const rim = Math.min(light, RIM);
      for (const [c, d, tone, over, off] of [
        [cx + side * (q < CROWN ? 0 : Math.max(0, skull[q - 2] - 4)), under - 1, start, line < 0 ? 0 : 1, 0],
        [edge, front[q], light, line < 0 ? 0 : 1, 0],
        [edge, (front[q] + shallow) / 2, light * 0.9 + rim * 0.1, line < 0 ? 0 : 1, 0],
        [edge, shallow, rim, line < 0 ? 0 : 1, 0],
        [edge, shallow, rim, 0, side],
      ]) {
        col.push(c);
        row.push(line < 0 ? rows[0] - 1 : rows[q]);
        depth.push(d);
        strength.push(tone);
        cover.push(over);
        beside.push(off);
      }
      if (line === top || row[from] !== row[from - 1] + 1) continue;
      for (const i of [0, 1, 2, 3]) tris.push(from - 5 + i, from - 4 + i, from + 1 + i, from - 5 + i, from + 1 + i, from + i);
    }
  }
  const f = (a: number[]) => Float32Array.from(a);
  // From one side to the other, five corners a row on each: down the back, and over the crown, front to back.
  const other = col.length / 2;
  const across = (i: number, j: number) => tris.push(i, i + other, j + other, i, j + other, j);
  for (let i = 3; i + 5 < other; i += 5) if (row[i + 5] === row[i] + 1) across(i, i + 5);
  const crown = top < 0 ? 5 : 0;
  for (const i of [1, 2]) across(crown + i, crown + i + 1);
  if (crown) for (const i of [1, 2]) across(i, crown + i);
  return { col: f(col), row: f(row), z: f(depth), b: f(strength), cover: f(cover), tris: Int32Array.from(tris), beside: Int8Array.from(beside) };
}

/**
 * The underside of the jaw: from the head's outline, below where its side ends, straight back. Facing front it is
 * behind the jaw; as the head turns it comes out on the side that comes round, in shade, over the neck it fades into.
 * It is seen on what is drawn there alone: a head with nothing under it has none.
 */
function underOf(R: number, C: number, isHead: Uint8Array, b: Float32Array, z: Float32Array): Surface {
  const [col, row, depth, strength, cover, tris]: number[][] = [[], [], [], [], [], []];
  const rows = [...Array(R).keys()].filter((r) => isHead.subarray(r * C, (r + 1) * C).includes(1));
  const from = Math.round((rows.length - 1) * CORNER);
  for (const side of [-1, 1])
    for (let q = from; q < rows.length; q++) {
      const line = isHead.subarray(rows[q] * C, (rows[q] + 1) * C);
      const c = side < 0 ? line.indexOf(1) : line.lastIndexOf(1);
      const i = rows[q] * C + c;
      // Darkest under the jaw's corner; toward the chin as dark as the picture's own shade there. None by the ear, and none at the end.
      const within = (by: number) => line[c - side * by] === 1; // of its own row alone, also at the grid's edge
      const own = within(2) ? b[i - 2 * side] : b[i];
      const full = clamp((q - from) / 6, 0, 1) * clamp((rows.length - q) / 7, 0, 1);
      const least = SHADE * (1 - clamp((q - from - 6) / 5, 0, 1));
      const first = col.length;
      // From a little inside the outline, so the jaw's own edge has it behind it, back in two steps. The outline's letters
      // are the head's to their outer edge, so it starts at their inner one, and shows by turning alone.
      for (const [back, over, inside] of [[1, 0.98, 5], [1, 0.98, 1], [UNDER * 0.4, 0.55, 1], [UNDER, 0, 1]]) {
        col.push(within(inside) ? c - side * inside : c - side);
        row.push(rows[q]);
        depth.push((within(inside) ? z[i - side * inside] : z[i]) - back);
        strength.push(clamp(own, least, 0.9));
        cover.push(over * full);
      }
      if (q > from && rows[q] === rows[q - 1] + 1) for (const k of [0, 1, 2]) tris.push(first - 4 + k, first - 3 + k, first + 1 + k, first - 4 + k, first + 1 + k, first + k);
    }
  const f = (a: number[]) => Float32Array.from(a);
  return { col: f(col), row: f(row), z: f(depth), b: f(strength), cover: f(cover), tris: Int32Array.from(tris), on: true };
}

/** A shape's rows, one digit a cell from 0 to 35, -1 for "."; it must be its grid's size. */
function digits(rows: string, { rows: R, cols: C }: Grid): Int8Array {
  const odd = /[^0-9a-z.\s]/.exec(rows);
  if (odd) throw new Error(`word-portrait: a shape is written in the digits 0 to 9, then a to z, and "." for none, not ${JSON.stringify(odd[0])}`);
  const lines = rows.trim().split(/\s*\n\s*/);
  if (lines.length !== R || lines.some((line) => line.length !== C))
    throw new Error(`word-portrait: the shape is a digit for every cell of its grid, so it has ${R} rows of ${C}`);
  return Int8Array.from(lines.join(""), (ch) => (ch === "." ? -1 : parseInt(ch, 36)));
}

/** Says which of a shape's numbers can't be, if any: the head would be drawn wrong, or not turn, and nothing would say why. */
function check({ depth, behind, back, front, col, row, from, lens }: Shape) {
  const wrong = (what: string) => new Error(`word-portrait: a shape's ${what}`);
  for (const [name, x] of Object.entries({ depth, behind: behind ?? "" })) if (typeof x !== "string") throw wrong(`${name} is written as text, a sign for every cell`);
  for (const [name, x] of Object.entries({ back, front, col, row })) if (!Number.isFinite(x)) throw wrong(`${name} is a number, not ${x}`);
  if (!(front > back)) throw wrong("front is in front of its back");
  if (from !== undefined && !(from > front)) throw wrong("from, where its picture was taken, is farther than its front");
  if (lens !== undefined && !(lens >= 0 && lens < Infinity)) throw wrong("lens is a number, 0 or more");
}

/** The head's shape: the one given with the grid, or one guessed from the grid alone. */
export function turnModel(grid: Grid, shape?: Shape): TurnModel {
  const steps = modelSteps(grid, shape);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** turnModel(), a part of the head at a time: it pauses after each, so a slow phone can paint in between. */
export function* modelSteps(grid: Grid, shape?: Shape): Generator<void, TurnModel> {
  const R = grid.rows;
  const C = grid.cols;
  const b = new Float32Array(R * C);
  const inFace = new Uint8Array(R * C);
  const face = new Int32Array(grid.cells.length);
  grid.cells.forEach(({ r, c, b: v }, k) => {
    b[r * C + c] = v;
    inFace[r * C + c] = 1;
    face[k] = r * C + c;
  });
  const guess = guessed(R, C, b, inFace, face);
  yield;
  const behind = new Float32Array(R * C).fill(-1);
  const { top, neck, bottom } = guess;
  const far = new Float32Array(R * C);
  const common = { rows: R, cols: C, top, neck, bottom, b, inFace, face, behind, far };
  if (!shape) return { ...common, head: surface(R, C, inFace, b, guess.z, guess.cx), share: guess.share, cx: guess.cx, cy: guess.cy, close: 0 };

  check(shape);
  const depth = digits(shape.depth, grid);
  const hidden = shape.behind === undefined ? null : digits(shape.behind, grid);
  const isHead = new Uint8Array(R * C);
  const z = new Float32Array(R * C);
  for (let i = 0; i < R * C; i++) {
    if (inFace[i] && depth[i] >= 0) {
      isHead[i] = 1;
      z[i] = shape.back + (depth[i] / 35) * (shape.front - shape.back);
      if (hidden && hidden[i] >= 0) behind[i] = hidden[i] / 35;
    } else if (inFace[i]) {
      behind[i] = b[i];
    }
  }
  // The body is nearest at the neck, under the chin, and its shoulders go back from there.
  const wide = face.reduce((most, i) => Math.max(most, Math.abs((i % C) - shape.col)), 1);
  for (let i = 0; i < R * C; i++) {
    const out = Math.min(1, Math.abs((i % C) - shape.col) / wide);
    far[i] = shape.back + (BODY[0] + (BODY[1] - BODY[0]) * out * out * (3 - 2 * out)) * (shape.front - shape.back);
  }
  // A digit is a step of depth a letter wide and more: averaged with its neighbours', the surface has no steps in it.
  const evened = (of: Float32Array) => {
    const out = new Float32Array(R * C);
    for (let i = 0; i < R * C; i++) {
      if (!isHead[i]) continue;
      let s = 0;
      let n = 0;
      around(i, R, C, 1, 1, (j) => {
        if (!isHead[j]) return;
        const w = j === i ? 4 : j % C === i % C || Math.floor(j / C) === Math.floor(i / C) ? 2 : 1;
        s += w * of[j];
        n += w;
      });
      out[i] = s / n;
    }
    return out;
  };
  const even = evened(z);
  yield;
  const head = surface(R, C, isHead, b, even, shape.col);
  yield;
  if (shape.lens) {
    // Evened once more: a step left over from the digits would be a hollow of its own.
    const deep = yield* hollows(R, C, isHead, b, evened(even), shape.back);
    head.inset = Float32Array.from(head.col, (c, v) => {
      if (head.cover[v]) return deep[head.row[v] * C + c];
      let s = 0;
      let n = 0;
      around(head.row[v] * C + c, R, C, 1, 1, (j) => isHead[j] && ((s += deep[j]), n++));
      return s / n;
    });
    yield;
  }
  let tall = 0;
  for (let r = 0; r < R; r++) if (isHead.subarray(r * C, (r + 1) * C).includes(1)) tall++;
  // A few rows are too small a head to have a side made for it.
  const sides = tall >= SMALLEST && {
    side: sideOf(R, C, isHead, b, even, shape.col, 1 / (shape.from ?? Infinity)),
    under: underOf(R, C, isHead, b, even),
  };
  yield;
  return {
    ...common,
    head,
    ...sides,
    share: new Float32Array(R).fill(1),
    cx: shape.col,
    cy: shape.row,
    close: 1 / (shape.from ?? Infinity),
  };
}

/** What the grid alone tells of its head: the neck, how much of the turn each row takes, and each cell's depth. */
function guessed(R: number, C: number, b: Float32Array, inFace: Uint8Array, face: Int32Array) {
  // Each row's span, smoothed over three rows each way.
  const has = new Uint8Array(R);
  const mid = new Float32Array(R);
  const half = new Float32Array(R);
  const first = new Int32Array(R);
  const last = new Int32Array(R);
  for (let r = 0; r < R; r++) {
    let lo = -1;
    let hi = -1;
    for (let c = 0; c < C; c++)
      if (inFace[r * C + c]) {
        if (lo < 0) lo = c;
        hi = c;
      }
    if (lo >= 0) {
      has[r] = 1;
      mid[r] = (lo + hi) / 2;
      half[r] = (hi - lo) / 2 + 0.5;
      first[r] = lo;
      last[r] = hi;
    }
  }
  const smooth = (a: Float32Array) => {
    const out = new Float32Array(R);
    for (let r = 0; r < R; r++) {
      if (!has[r]) continue;
      let s = 0;
      let n = 0;
      for (let q = Math.max(0, r - 3); q <= Math.min(R - 1, r + 3); q++)
        if (has[q]) {
          s += a[q];
          n++;
        }
      out[r] = s / n;
    }
    return out;
  };
  const CR = smooth(mid);
  const WR = smooth(half);
  // A row wider than its smoothed width keeps all its cells on the ellipse, so its edge doesn't flatten and jump.
  for (let r = 0; r < R; r++)
    if (has[r]) WR[r] = Math.max(WR[r], CR[r] - first[r] + 0.5, last[r] - CR[r] + 0.5);
  const rows = [...Array(R).keys()].filter((r) => has[r]);
  const top = rows[0] ?? 0;
  const bottom = rows[rows.length - 1] ?? 0;
  let neck = top;
  let narrowest = Infinity;
  for (let r = Math.round(top + (bottom - top) * 0.33); r < bottom - 2; r++)
    if (has[r] && WR[r] < narrowest) {
      narrowest = WR[r];
      neck = r;
    }
  // Below the neck the turn fades out, and the shoulders keep still.
  const share = new Float32Array(R);
  for (let r = 0; r < R; r++) share[r] = r <= neck ? 1 : Math.max(0, 1 - (r - neck) / Math.max(1, Math.min(NECK, bottom - neck)));
  let cx = 0;
  let n = 0;
  for (let r = top; r <= neck; r++)
    if (has[r]) {
      cx += CR[r];
      n++;
    }
  cx = n ? cx / n : (C - 1) / 2;
  const cy = (top + neck) / 2;
  const hh = (neck - top) / 2 + 0.5;

  // The face's light and dark, blurred, against its row's mean: the relief.
  const blur = new Float32Array(R * C);
  for (let i = 0; i < R * C; i++) {
    let s = 0;
    let k = 0;
    around(i, R, C, 1, 2, (j) => {
      s += b[j];
      k++;
    });
    blur[i] = s / k;
  }
  const rowMean = new Float32Array(R);
  for (let r = 0; r < R; r++) {
    let s = 0;
    let k = 0;
    for (let c = 0; c < C; c++)
      if (inFace[r * C + c]) {
        s += blur[r * C + c];
        k++;
      }
    rowMean[r] = k ? s / k : 0;
  }
  const z = new Float32Array(R * C);
  for (const i of face) {
    const r = Math.floor(i / C);
    const u = clamp(((i % C) - CR[r]) / WR[r], -1, 1);
    const v = clamp((r - cy) / hh, -1, 1);
    const curve = r <= neck ? Math.sqrt(Math.max(0.2, 1 - 0.8 * v * v)) : 1;
    z[i] = DEPTH * WR[r] * Math.sqrt(1 - u * u) * curve - RELIEF * (blur[i] - rowMean[r]);
  }
  return { top, neck, bottom, share, z, cx, cy };
}
