/*
 * The portrait's turn: the head's surface (model.ts) turned toward the pointer. A pose turns (yaw) then tilts (pitch)
 * the surface's corners about the head's middle, and each letter, which keeps its place, takes the strength the surface
 * shows there, read between the corners round it: so a tone glides from letter to letter, finer than a letter's width.
 * The nearest part of the surface wins, and passes in front of the body, which keeps still. At no turn the pose is the
 * grid itself. No model and no library. Pure: no DOM, tested on its own.
 */
import { CELL_ASPECT, TURN, type Surface, type TurnModel } from "./model.js";

export { TURN };
/** How far the head tilts up and down, at most (radians). */
export const TILT = (8 * Math.PI) / 180;

const SPRING = 13; // how fast the head follows (radians a second), and
const DAMPING = 0.8; // how it settles: a trace past where it was asked to face, then there
const PULL = 1.6; // how soon the pointer has the head most of the way round, before it slows toward the limit
const EDGE = 1e-4; // the corners are 32-bit numbers: a letter exactly on the surface's edge must not fall off it by their rounding
const FAINT = 0.02; // less cover than this draws nothing, and
const SOLID = 0.999; // from this much on it is all there
const OUTLINE = 0.45; // with this share of the letters round it covered a letter is at the outline, all but nothing, and
const INSIDE = 0.95; // with this much it is inside it, as strong as it is
const FILL = 4; // how far to each side a pale tip looks for the hair it lies in, in letters
const ROUND = Math.sin((5 * Math.PI) / 180); // turned this far, the pale tips at the near outline have the rest of the head behind them

/**
 * Where a surface's corners are at a pose and how much of a pale tip each is there, the depth of its solid part at each
 * cell and what is under it, its fading edge there (depth, cover and light), and how deep in a hollow each is: kept with
 * it, so a pose makes nothing new.
 */
type Scratch = Record<"x" | "y" | "d" | "tip" | "near" | "under" | "edge" | "over" | "pale" | "full" | "across" | "tips" | "sunk" | "edgeSunk", Float32Array>;
const scratch = new WeakMap<Surface, Scratch>();

/**
 * The strength each cell is drawn at with the head turned `yaw` (right is positive) and tilted `pitch` (up), and -1
 * where nothing is drawn (a face cell may be drawn at no strength: the portrait's faintest letters). `depth`, if given,
 * takes how near each of them is, in glyph widths in front of the head's axis, and `hollow` how deep it is in a hollow of
 * the face, in the same: 0 for none.
 */
export function pose(m: TurnModel, yaw: number, pitch: number, out = new Float32Array(m.rows * m.cols), depth?: Float32Array, hollow?: Float32Array): Float32Array {
  depth?.set(m.far);
  hollow?.fill(0);
  if (yaw === 0 && pitch === 0) {
    out.fill(-1);
    for (const i of m.face) out[i] = m.b[i];
    const { row, col, z, cover, inset } = m.head;
    for (let v = 0; v < z.length; v++)
      if (cover[v]) {
        if (depth) depth[row[v] * m.cols + col[v]] = z[v];
        if (hollow && inset) hollow[row[v] * m.cols + col[v]] = inset[v];
      }
    return out;
  }
  out.set(m.behind);
  if (m.side) {
    draw(m, m.side, yaw, pitch, out, depth, hollow);
    thinOut(m, m.side, out);
  }
  if (m.under) draw(m, m.under, yaw, pitch, out, depth, hollow);
  draw(m, m.head, yaw, pitch, out, depth, hollow);
  if (m.side) fill(m, m.head, Math.min(1, Math.hypot(yaw, pitch) / Math.asin(ROUND)), out);
  return out;
}

/**
 * Fades what a surface has just drawn toward its outline, over three letters, as hair ends in the picture: what comes
 * round from behind the picture's own pale tips is never a dark rim outside them. How near the outline is comes from how
 * much of the letters round each one is covered, so it glides. What stands behind it, as the neck does, is no outline.
 */
function thinOut(m: TurnModel, s: Surface, out: Float32Array) {
  const { rows: R, cols: C } = m;
  const { near, over, across, full } = scratch.get(s)!;
  for (let at = 0; at < full.length; at++) full[at] = near[at] > -Infinity || m.behind[at] >= 0 ? 1 : over[at];
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      const at = r * C + c;
      let sum = 0;
      for (let p = Math.max(0, c - 2); p <= Math.min(C - 1, c + 2); p++) sum += full[at - c + p];
      across[at] = sum / 5;
    }
  for (let at = 0; at < full.length; at++) {
    if (near[at] === -Infinity && !over[at]) continue;
    const share = ((at < C ? 0 : across[at - C]) + across[at] + (at + C < across.length ? across[at + C] : 0)) / 3;
    out[at] = Math.min(out[at], Math.max(0, (share - OUTLINE) / (INSIDE - OUTLINE)));
  }
}

/**
 * Evens out the pale tips a surface has just drawn, where they lie in the hair instead of at its end: a tip is no paler
 * than the stronger letters on both its sides. `much` is how much of that is done, so it comes in with the turn.
 */
function fill(m: TurnModel, s: Surface, much: number, out: Float32Array) {
  const { rows: R, cols: C } = m;
  const { tips, across } = scratch.get(s)!;
  across.set(out);
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      const at = r * C + c;
      if (!(tips[at] > 0)) continue;
      let [left, right] = [0, 0];
      for (let k = 1; k <= FILL; k++) {
        if (c >= k) left = Math.max(left, across[at - k]);
        if (c + k < C) right = Math.max(right, across[at + k]);
      }
      const even = Math.min(left, right);
      if (even > across[at]) out[at] = Math.max(0, across[at]) + much * Math.min(1, tips[at]) * (even - Math.max(0, across[at]));
    }
}

/** Draws a surface, turned and tilted, over what `out` already shows; `depth` and `hollow` follow what is seen. */
function draw(m: TurnModel, s: Surface, yaw: number, pitch: number, out: Float32Array, depth?: Float32Array, hollow?: Float32Array) {
  const { rows: R, cols: C } = m;
  const { col, row, z, b, cover, tris, beside, thin, inset } = s;
  let w = scratch.get(s);
  if (!w) {
    const [corners, cells] = [() => new Float32Array(col.length), () => new Float32Array(R * C)];
    w = { x: corners(), y: corners(), d: corners(), tip: corners(), near: cells(), under: cells(), edge: cells(), over: cells(), pale: cells(), full: cells(), across: cells(), tips: cells(), sunk: cells(), edgeSunk: cells() };
    scratch.set(s, w);
  }
  const { x, y, d, tip, near, under, edge, over, pale, tips, sunk, edgeSunk } = w;
  // The left outline comes round as the head turns right, the right one as it turns left, the crown as it looks down.
  const round = [Math.sin(yaw), Math.sin(-yaw), Math.sin(-pitch)].map((a) => Math.max(0, Math.min(1, a / ROUND)));
  let r = -1;
  let [cs, sn, cp, sp] = [1, 0, 1, 0];
  for (let v = 0; v < col.length; v++) {
    if (row[v] !== r) {
      r = row[v];
      cs = Math.cos(yaw * m.share[r]);
      sn = Math.sin(yaw * m.share[r]);
      cp = Math.cos(pitch * m.share[r]);
      sp = Math.sin(pitch * m.share[r]);
    }
    // What stands nearer the camera looks larger: from the picture to the head's own measure, turned, and back.
    const own = 1 - z[v] * m.close;
    const dx = (col[v] - m.cx) * own;
    const dy = ((r - m.cy) / CELL_ASPECT) * own;
    const z1 = -dx * sn + z[v] * cs;
    d[v] = dy * sp + z1 * cp;
    const seen = 1 / (1 - d[v] * m.close);
    x[v] = m.cx + (dx * cs + z[v] * sn) * seen;
    y[v] = m.cy + (dy * cp - z1 * sp) * CELL_ASPECT * seen;
    if (m.side && thin) tip[v] = Math.max(thin[0][v] * round[0], thin[1][v] * round[1], thin[2][v] * round[2]);
    if (beside?.[v]) [x[v], y[v], d[v]] = [x[v - 1] + beside[v], y[v - 1], d[v - 1]];
  }

  under.set(out);
  near.fill(-Infinity);
  over.fill(0);
  tips.fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const [i, j, k] = [tris[t], tris[t + 1], tris[t + 2]];
    const [ax, ay] = [x[i], y[i]];
    const [bx, by] = [x[j] - ax, y[j] - ay];
    const [ex, ey] = [x[k] - ax, y[k] - ay];
    const area = bx * ey - ex * by;
    if (Math.abs(area) < 1e-9 || (thin && area < 0)) continue; // edge on, or a part of the head that has turned its back
    const c0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, ex) - EDGE));
    const c1 = Math.min(C - 1, Math.floor(ax + Math.max(0, bx, ex) + EDGE));
    const r0 = Math.max(0, Math.ceil(ay + Math.min(0, by, ey) - EDGE));
    const r1 = Math.min(R - 1, Math.floor(ay + Math.max(0, by, ey) + EDGE));
    for (let q = r0; q <= r1; q++)
      for (let p = c0; p <= c1; p++) {
        const wj = ((p - ax) * ey - ex * (q - ay)) / area;
        const wk = (bx * (q - ay) - (p - ax) * by) / area;
        const wi = 1 - wj - wk;
        if (wi < -EDGE || wj < -EDGE || wk < -EDGE) continue;
        const deep = wi * d[i] + wj * d[j] + wk * d[k];
        const at = q * C + p;
        if (deep <= near[at]) continue;
        const covers = Math.min(1, Math.max(0, wi * cover[i] + wj * cover[j] + wk * cover[k]));
        if (covers < FAINT || (covers < SOLID && covers <= over[at])) continue;
        const back = under[at]; // a pale tip is no paler than what is behind it
        const light = wi * Math.max(b[i], tip[i] * back) + wj * Math.max(b[j], tip[j] * back) + wk * Math.max(b[k], tip[k] * back);
        if (thin) tips[at] = wi * thin[2][i] + wj * thin[2][j] + wk * thin[2][k]; // the hair's: a jaw's edge lies on the neck
        // What is solid hides what is behind it; where the edge fades it hides nothing, and is laid over it all at the end.
        const sinks = inset ? Math.max(0, wi * inset[i] + wj * inset[j] + wk * inset[k]) : 0;
        if (covers < SOLID) [edge[at], edgeSunk[at], over[at], pale[at]] = [deep, sinks, covers, light];
        else [near[at], sunk[at], out[at]] = [deep, sinks, Math.min(1, light)];
      }
  }
  for (let at = 0; at < over.length; at++) {
    if (near[at] > -Infinity) {
      if (depth) depth[at] = near[at];
      if (hollow) hollow[at] = sunk[at];
    }
    if (!over[at] || edge[at] <= near[at] || (s.on && out[at] < 0)) continue;
    // As near as what shows most: with nothing behind it, the edge itself.
    const share = out[at] < 0 ? 1 : over[at];
    if (depth) depth[at] = share * edge[at] + (1 - share) * depth[at];
    if (hollow) hollow[at] = share * edgeSunk[at] + (1 - share) * hollow[at];
    out[at] = Math.min(1, over[at] * pale[at] + (1 - over[at]) * Math.max(0, out[at]));
  }
}

/**
 * Where the head faces for a pointer at (x, y) in the window. A pixel turns it as much on one side as on the other,
 * however far off centre it sits: it is all the way round at the window's farther edge, and slows toward that limit
 * rather than stopping at it. Right is a positive turn, up a positive tilt.
 */
export function aim(x: number, y: number, head: { x: number; y: number }, view: { width: number; height: number }) {
  const share = (d: number, before: number, after: number) =>
    Math.tanh(PULL * Math.min(1, Math.max(-1, d / Math.max(before, after, 1)))) / Math.tanh(PULL);
  const across = share(x - head.x, head.x, view.width - head.x);
  const down = share(y - head.y, head.y, view.height - head.y);
  return { yaw: across * TURN, pitch: (0 - down) * TILT };
}

/** One of the head's two angles on its way: where it is, and how fast it is going (a second). */
export type Moving = { at: number; speed: number };

/**
 * Moves `s` on by `dt` seconds toward `to`, as a head goes: it gathers speed, and settles. A spring, worked out exactly
 * for any `dt`, so it goes the same way however fast the screen draws, and asked elsewhere on the way it goes on from
 * where it is, as fast as it was going.
 */
export function follow(s: Moving, to: number, dt: number) {
  const fade = Math.exp(-DAMPING * SPRING * dt);
  const swing = SPRING * Math.sqrt(1 - DAMPING * DAMPING);
  const cs = Math.cos(swing * dt);
  const sn = Math.sin(swing * dt);
  const off = s.at - to;
  const lead = (s.speed + DAMPING * SPRING * off) / swing;
  s.at = to + fade * (off * cs + lead * sn);
  s.speed = fade * ((lead * swing - DAMPING * SPRING * off) * cs - (off * swing + DAMPING * SPRING * lead) * sn);
}

/**
 * Every cell a pose within the limits can draw into: facing front and the four corners of the limits, one cell wider
 * all round for the poses in between (a cell moves along a gentle curve as the head turns, never far off its ends).
 */
export function reach(m: TurnModel): Uint8Array {
  const steps = reachSteps(m);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** reach(), a pose at a time: it pauses after each of the five, so a slow phone can paint in between. */
export function* reachSteps(m: TurnModel): Generator<void, Uint8Array> {
  const C = m.cols;
  const R = m.rows;
  const hit = new Uint8Array(R * C);
  const out = new Float32Array(R * C);
  for (const [a, e] of [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    pose(m, a * TURN, e * TILT, out);
    for (let i = 0; i < out.length; i++) if (out[i] >= 0) hit[i] = 1;
    yield;
  }
  const wide = new Uint8Array(R * C);
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      if (!hit[r * C + c]) continue;
      for (let q = Math.max(0, r - 1); q <= Math.min(R - 1, r + 1); q++)
        for (let p = Math.max(0, c - 1); p <= Math.min(C - 1, c + 1); p++) wide[q * C + p] = 1;
    }
  return wide;
}

/**
 * Each cell's place in the word stream. The face's cells keep theirs, in reading order (the k-th is k), so at rest
 * the portrait reads as it always has; a cell beside the face continues its row's words, and a row with no face takes
 * the nearest face row's places, so a face turning into them shows words. Places may be negative: read them modulo
 * the stream's length.
 */
export function streamPositions(m: TurnModel): Int32Array {
  const C = m.cols;
  const R = m.rows;
  const p = new Int32Array(R * C);
  const filled = new Uint8Array(R);
  m.face.forEach((i, k) => (p[i] = k));
  for (let r = 0; r < R; r++) {
    let first = -1;
    for (let c = 0; c < C && first < 0; c++) if (m.inFace[r * C + c]) first = c;
    if (first < 0) continue;
    filled[r] = 1;
    for (let c = first - 1; c >= 0; c--) p[r * C + c] = p[r * C + c + 1] - 1;
    for (let c = first + 1; c < C; c++) if (!m.inFace[r * C + c]) p[r * C + c] = p[r * C + c - 1] + 1;
  }
  for (let r = 0; r < R; r++) {
    if (filled[r]) continue;
    let near = -1;
    for (let d = 1; d < R && near < 0; d++) {
      if (r - d >= 0 && filled[r - d]) near = r - d;
      else if (r + d < R && filled[r + d]) near = r + d;
    }
    for (let c = 0; c < C; c++) p[r * C + c] = p[near * C + c] + (r - near) * C;
  }
  return p;
}
