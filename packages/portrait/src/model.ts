/*
 * A head's shape in depth, over its grid. Given (Shape), each of the head's cells says how far it stands in front of the
 * axis the head turns about, the body keeps still behind it, and what the head hides at rest is there to be uncovered.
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
  /** Three corners a triangle. */
  tris: Int32Array;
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
  head: Surface;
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

/** The surface over the cells `isHead` marks, with their strengths and depths. */
function surface(R: number, C: number, isHead: Uint8Array, b: Float32Array, z: Float32Array): Surface {
  const corner = new Int32Array(R * C).fill(-1);
  const col: number[] = [];
  const row: number[] = [];
  const depth: number[] = [];
  const strength: number[] = [];
  const cover: number[] = [];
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
  }
  const tris: number[] = [];
  for (let r = 0; r < R - 1; r++)
    for (let c = 0; c < C - 1; c++) {
      const [p, q, s, t] = [r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1].map((i) => corner[i]);
      if (p < 0 || q < 0 || s < 0 || t < 0 || !(cover[p] || cover[q] || cover[s] || cover[t])) continue;
      tris.push(p, q, t, p, t, s);
    }
  const f = (a: number[]) => Float32Array.from(a);
  return { col: f(col), row: f(row), z: f(depth), b: f(strength), cover: f(cover), tris: Int32Array.from(tris) };
}

/** A shape's rows, one digit a cell from 0 to 35, -1 for "."; it must be its grid's size. */
function digits(rows: string, { rows: R, cols: C }: Grid): Int8Array {
  const lines = rows.trim().split(/\r?\n/);
  if (lines.length !== R || lines.some((line) => line.length !== C))
    throw new Error(`word-portrait: the shape is a digit for every cell of its grid, so it has ${R} rows of ${C}`);
  return Int8Array.from(lines.join(""), (ch) => (ch === "." ? -1 : parseInt(ch, 36)));
}

/** The head's shape: the one given with the grid, or one guessed from the grid alone. */
export function turnModel(grid: Grid, shape?: Shape): TurnModel {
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
  const behind = new Float32Array(R * C).fill(-1);
  const { top, neck, bottom } = guess;
  const common = { rows: R, cols: C, top, neck, bottom, b, inFace, face, behind };
  if (!shape) return { ...common, head: surface(R, C, inFace, b, guess.z), share: guess.share, cx: guess.cx, cy: guess.cy, close: 0 };

  const depth = digits(shape.depth, grid);
  const hidden = shape.behind === undefined ? null : digits(shape.behind, grid);
  const isHead = new Uint8Array(R * C);
  const z = new Float32Array(R * C);
  for (let i = 0; i < R * C; i++) {
    if (inFace[i] && depth[i] >= 0) {
      isHead[i] = 1;
      z[i] = shape.back + (depth[i] / 35) * (shape.front - shape.back);
      if (hidden && hidden[i] >= 0) behind[i] = hidden[i] / 35;
    } else if (inFace[i]) behind[i] = b[i];
  }
  // A digit is a step of depth a letter wide and more: averaged with its neighbours', the surface has no steps in it.
  const even = new Float32Array(R * C);
  for (let i = 0; i < R * C; i++) {
    if (!isHead[i]) continue;
    let s = 0;
    let n = 0;
    around(i, R, C, 1, 1, (j) => {
      if (!isHead[j]) return;
      const w = j === i ? 4 : j % C === i % C || Math.floor(j / C) === Math.floor(i / C) ? 2 : 1;
      s += w * z[j];
      n += w;
    });
    even[i] = s / n;
  }
  return { ...common, head: surface(R, C, isHead, b, even), share: new Float32Array(R).fill(1), cx: shape.col, cy: shape.row, close: 1 / (shape.from ?? Infinity) };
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
