/*
 * The portrait's turn: the head drawn from the portrait's own grid, turned toward the pointer. No model and no library:
 * each row's span gives the head's width there, each cell's depth is an ellipse across its row (curving back at the
 * forehead and chin) plus a little relief from the face's light and dark, and a pose turns (yaw) then tilts (pitch)
 * every face cell about the head's middle and draws it into the cells it lands in, the nearest winning. At no turn
 * every cell lands in itself, so the pose is the grid itself. Pure: no DOM, tested on its own.
 */

import type { Grid } from "./types.js";

/** How far the head turns left and right, and tilts up and down, at most (radians). */
export const TURN = (22 * Math.PI) / 180;
export const TILT = (12 * Math.PI) / 180;
/** A glyph's width over its line height, as the portrait draws them: depth is counted in glyph widths. */
export const CELL_ASPECT = 0.62;

const DEPTH = 0.85; // how round the head is: its depth at the middle, as a share of its half width
const RELIEF = 0.4; // how far the face's darks (eye sockets, under the nose) sit back
const BODY = 0.25; // the share of the turn the lowest rows take, below the neck
const FADE = 1.4; // how much a surface fades as it turns away, or comes up as it turns toward you
const GAP = 6; // the widest gap inside a turned row that is closed from its ends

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
  /** Per face cell: its depth, in glyph widths, and the way it faces (a unit normal). */
  z: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  /** Per row: the share of the turn it takes (1 for the head, less below the neck). */
  share: Float32Array;
  /** Per row: the share of the tilt it takes: 1 for the head, nothing at the bust's foot, which stays on the floor. */
  tilt: Float32Array;
  /** The head's middle: the axis it turns about. */
  cx: number;
  cy: number;
};

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** The head's shape, from the grid alone. */
export function turnModel(grid: Grid): TurnModel {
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
  const share = new Float32Array(R);
  for (let r = 0; r < R; r++) share[r] = r <= neck ? 1 : Math.max(BODY, 1 - (r - neck) / 10);
  // A nod is the neck's: below it the tilt fades out down the chest, so the bust's foot never lifts off the floor.
  const tilt = new Float32Array(R);
  for (let r = 0; r < R; r++) tilt[r] = r <= neck ? 1 : Math.max(0, 1 - (r - neck) / Math.max(1, bottom - neck));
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
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      let s = 0;
      let k = 0;
      for (let q = Math.max(0, r - 1); q <= Math.min(R - 1, r + 1); q++)
        for (let p = Math.max(0, c - 2); p <= Math.min(C - 1, c + 2); p++) {
          s += b[q * C + p];
          k++;
        }
      blur[r * C + c] = s / k;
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
  const nx = new Float32Array(R * C);
  const ny = new Float32Array(R * C);
  const nz = new Float32Array(R * C);
  for (const i of face) {
    const r = Math.floor(i / C);
    const c = i % C;
    const u = clamp((c - CR[r]) / WR[r], -1, 1);
    const v = clamp((r - cy) / hh, -1, 1);
    const head = r <= neck;
    const curve = head ? Math.sqrt(Math.max(0.2, 1 - 0.8 * v * v)) : 1;
    z[i] = DEPTH * WR[r] * Math.sqrt(1 - u * u) * curve - RELIEF * 6 * (blur[i] - rowMean[r]);
    nx[i] = u;
    ny[i] = head ? 0.6 * v : 0;
    nz[i] = Math.sqrt(Math.max(0, 1 - u * u - ny[i] * ny[i]));
  }
  return { rows: R, cols: C, top, neck, bottom, b, inFace, face, z, nx, ny, nz, share, tilt, cx, cy };
}

const scratch = new WeakMap<TurnModel, { s: Float32Array; near: Float32Array }>();
/** Where in its cell each of a cell's nine samples sits: closer to the middle than to the edge, so at rest it stays. */
const SUB = [-1 / 3, 0, 1 / 3];

/**
 * The strength each cell is drawn at with the head turned `yaw` (right is positive) and tilted `pitch` (up), and -1
 * where no face is drawn (a face cell may be drawn at no strength: the portrait's faintest letters). Each face
 * cell is sampled at nine points, its depth between them taken from its neighbours, and each point is drawn into the
 * cell it lands in, the nearest winning: where a turn stretches the near side apart, the samples still cover it.
 */
export function pose(m: TurnModel, yaw: number, pitch: number, out = new Float32Array(m.rows * m.cols)): Float32Array {
  const C = m.cols;
  const R = m.rows;
  let w = scratch.get(m);
  if (!w) {
    w = { s: new Float32Array(R * C), near: new Float32Array(R * C) };
    scratch.set(m, w);
  }
  const { s: S, near } = w;
  out.fill(-1);
  near.fill(-Infinity);
  for (const i of m.face) {
    const r = Math.floor(i / C);
    const c = i % C;
    const th = yaw * m.share[r];
    const ph = pitch * m.tilt[r];
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    const cp = Math.cos(ph);
    const sp = Math.sin(ph);
    // How much more, or less, the surface faces you than at rest.
    const nz1 = -m.nx[i] * sn + m.nz[i] * cs;
    const nz2 = m.ny[i] * sp + nz1 * cp;
    S[i] = Math.min(1, m.b[i] * clamp(1 + FADE * (nz2 - m.nz[i]), 0.12, 1.3));
    const z0 = m.z[i];
    const zl = c > 0 && m.inFace[i - 1] ? m.z[i - 1] : z0;
    const zr = c < C - 1 && m.inFace[i + 1] ? m.z[i + 1] : z0;
    const zu = r > 0 && m.inFace[i - C] ? m.z[i - C] : z0;
    const zd = r < R - 1 && m.inFace[i + C] ? m.z[i + C] : z0;
    for (const dy of SUB)
      for (const dx of SUB) {
        const z = z0 + (dx < 0 ? -dx * (zl - z0) : dx * (zr - z0)) + (dy < 0 ? -dy * (zu - z0) : dy * (zd - z0));
        const x = c + dx - m.cx;
        const y = (r + dy - m.cy) / CELL_ASPECT;
        const x1 = x * cs + z * sn;
        const z1 = -x * sn + z * cs;
        const p = Math.round(m.cx + x1);
        const q = Math.round(m.cy + (y * cp - z1 * sp) * CELL_ASPECT);
        if (p < 0 || p >= C || q < 0 || q >= R) continue;
        const d = y * sp + z1 * cp;
        const j = q * C + p;
        if (d > near[j]) {
          near[j] = d;
          out[j] = S[i];
        }
      }
  }
  // A last safety net: a gap of up to GAP cells inside a turned row takes its ends' strengths. At rest no row has one
  // (the face has no holes), so the pose is still the grid.
  for (let r = 0; r < R; r++) {
    let prev = -1;
    for (let c = 0; c < C; c++) {
      const j = r * C + c;
      if (near[j] === -Infinity) continue;
      if (prev >= 0 && c - prev > 1 && c - prev - 1 <= GAP)
        for (let k = prev + 1; k < c; k++) {
          const f = (k - prev) / (c - prev);
          out[r * C + k] = out[r * C + prev] * (1 - f) + out[j] * f;
          near[r * C + k] = Math.min(near[r * C + prev], near[j]);
        }
      prev = c;
    }
  }
  return out;
}

/**
 * Where the head faces for a pointer at (x, y) in the window: its distance from the head's middle, as a share of the
 * way from there to the window's edge on that side, so each edge is the full turn or tilt however far off centre the
 * head sits. Right is a positive turn, up a positive tilt. An edge counts as at least a sixth of the window away, so a
 * head near one, or scrolled past it, never snaps round.
 */
export function aim(x: number, y: number, head: { x: number; y: number }, view: { width: number; height: number }) {
  const share = (d: number, before: number, after: number, span: number) =>
    clamp(d / Math.max(d < 0 ? before : after, span / 6), -1, 1);
  const across = share(x - head.x, head.x, view.width - head.x, view.width);
  const down = share(y - head.y, head.y, view.height - head.y, view.height);
  return { yaw: across * TURN, pitch: (0 - down) * TILT };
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
