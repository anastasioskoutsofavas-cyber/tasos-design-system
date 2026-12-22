import { describe, expect, it } from "vitest";
import { parseGrid } from "../src/layout.js";
import { aim, pose, reach, streamPositions, TILT, TURN, turnModel } from "../src/turn.js";
import { bustGrid } from "./fixtures/bust.js";
import { ringGrid } from "./fixtures/ring.js";

const g = parseGrid(bustGrid);
const m = turnModel(g);
const C = g.cols;
const R = g.rows;
// At rest: each face cell's strength, and -1 where no face is drawn.
const rest = new Float32Array(R * C).fill(-1);
for (const { r, c, b } of g.cells) rest[r * C + c] = b;

const headRows = Array.from({ length: m.neck - m.top + 1 }, (_, i) => m.top + i);

/** A made-up bust, 40 rows of 60 cells: an oval head, a neck, wide shoulders, and one dark dot at the face's middle. */
const dotted = turnModel({
  rows: 40,
  cols: 60,
  cells: Array.from({ length: 40 * 60 }, (_, i) => ({ r: Math.floor(i / 60), c: i % 60 }))
    .filter(({ r, c }) => {
      if (r >= 3 && r <= 29) return ((c - 30) / 13) ** 2 + ((r - 16) / 13.5) ** 2 <= 1;
      if (r <= 32) return Math.abs(c - 30) <= 4;
      return Math.abs(c - 30) <= 4 + (r - 32) * 3.5;
    })
    .map(({ r, c }) => ({ r, c, b: r === 16 && c === 30 ? 1 : 0.2 })),
});

describe("the portrait's turn", () => {
  it("turns at most 22° left and right and 12° up and down", () => {
    expect(TURN).toBeCloseTo((22 * Math.PI) / 180);
    expect(TILT).toBeCloseTo((12 * Math.PI) / 180);
  });

  it("at rest is the grid itself, every cell exactly, and -1 where no face is drawn", () => {
    expect(Array.from(pose(m, 0, 0))).toEqual(Array.from(rest));
  });

  it("turns toward the pointer: right moves the face right, left moves it left, up moves it up", () => {
    // A made-up head with one dark dot at its middle: the dot shows where the face's front goes.
    const at = (yaw: number, pitch: number) => {
      const s = pose(dotted, yaw, pitch);
      let best = -1;
      for (let i = 0; i < s.length; i++) if (s[i] > 0.6 && (best < 0 || s[i] > s[best])) best = i;
      return { r: Math.floor(best / 60), c: best % 60 };
    };
    expect(at(0, 0)).toEqual({ r: 16, c: 30 });
    expect(at(TURN, 0).c).toBeGreaterThan(31);
    expect(at(-TURN, 0).c).toBeLessThan(29);
    expect(at(0, TILT).r).toBeLessThan(16);
    expect(at(0, -TILT).r).toBeGreaterThan(16);
  });

  // Every pose on a grid across the limits, pure turns and pure tilts included, and two that tore once.
  const poses: [number, number][] = [[0, -TILT], [-0.9 * TURN, -0.4 * TILT]];
  for (let a = -4; a <= 4; a++) for (let e = -4; e <= 4; e++) poses.push([(a / 4) * TURN, (e / 4) * TILT]);

  it("leaves no hole in a turned row, between its first and last letter", () => {
    for (const [yaw, pitch] of poses) {
      const s = pose(m, yaw, pitch);
      for (let r = m.top; r <= m.bottom; r++) {
        const drawn = Array.from({ length: C }, (_, c) => s[r * C + c] >= 0);
        const first = drawn.indexOf(true);
        const last = drawn.lastIndexOf(true);
        if (first < 0) continue;
        expect(drawn.slice(first, last + 1).every(Boolean), `row ${r} at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBe(true);
      }
    }
  });

  it("keeps the bust on its floor however the head turns or tilts: its last row stays drawn", () => {
    const last = (s: Float32Array) => Array.from({ length: C }, (_, c) => s[m.bottom * C + c] >= 0).filter(Boolean).length;
    const atRest = last(rest);
    expect(atRest).toBeGreaterThan(70);
    // A side may give up a cell at the shoulder's edge as the body turns; the row itself stays down.
    for (const [yaw, pitch] of poses) expect(last(pose(m, yaw, pitch)), `${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeGreaterThanOrEqual(atRest - 2);
  });

  it("turns the shoulders less than the head, as below a neck", () => {
    expect(dotted.neck).toBeGreaterThanOrEqual(29);
    expect(dotted.neck).toBeLessThanOrEqual(32);
    expect(dotted.share[16]).toBe(1);
    expect(dotted.share[39]).toBeLessThan(0.5);
  });

  it("knows every cell a turn can draw into", () => {
    const can = reach(m);
    for (const yaw of [-TURN, -0.7 * TURN, -TURN / 2, 0, TURN / 3, 0.6 * TURN, TURN])
      for (const pitch of [-TILT, -0.4 * TILT, 0, TILT / 2, 0.8 * TILT, TILT]) {
        const s = pose(m, yaw, pitch);
        for (let i = 0; i < s.length; i++) if (s[i] >= 0) expect(can[i], `cell ${i}`).toBe(1);
      }
  });

  it("keeps the face's letters in reading order and gives every cell a turn reaches its row's next letters", () => {
    const p = streamPositions(m);
    g.cells.forEach(({ r, c }, k) => expect(p[r * C + c]).toBe(k));
    // A cell beside the face continues its row's words: one more than the face's last letter in that row.
    const can = reach(m);
    for (const r of headRows) {
      const face = g.cells.filter((q) => q.r === r);
      const last = face[face.length - 1];
      if (last.c + 1 < C && can[r * C + last.c + 1]) expect(p[r * C + last.c + 1]).toBe(p[r * C + last.c] + 1);
    }
  });

  it("faces the pointer all the way to each edge of the window, however far off centre the head is", () => {
    // A head right of centre and high up, as on a wide screen: 1000 across a window of 1440, 300 down one of 900.
    const head = { x: 1000, y: 300 };
    const view = { width: 1440, height: 900 };
    const at = (x: number, y: number) => aim(x, y, head, view);
    expect(at(1000, 300)).toEqual({ yaw: 0, pitch: 0 });
    expect(at(1440, 300).yaw).toBeCloseTo(TURN);
    expect(at(0, 300).yaw).toBeCloseTo(-TURN);
    expect(at(1220, 300).yaw).toBeCloseTo(TURN / 2);
    expect(at(500, 300).yaw).toBeCloseTo(-TURN / 2);
    expect(at(1000, 0).pitch).toBeCloseTo(TILT);
    expect(at(1000, 900).pitch).toBeCloseTo(-TILT);
    expect(at(1000, 600).pitch).toBeCloseTo(-TILT / 2);
    // Past the window, or with the head scrolled away above it: never past the limits.
    expect(at(-50, -400)).toEqual({ yaw: -TURN, pitch: TILT });
    const gone = aim(700, 450, { x: 1000, y: -200 }, view);
    expect(gone.pitch).toBeGreaterThanOrEqual(-TILT);
    expect(gone.pitch).toBeLessThan(0);
  });

  it.each([
    ["a ring, with no neck and a hole in it", ringGrid],
    ["one row", "5zz5"],
    ["one cell", "z"],
    ["nothing at all", "....\n...."],
  ])("takes %s: at rest it is the grid, and no turn throws or gives a strength that isn't one", (_, grid) => {
    const q = parseGrid(grid);
    const n = turnModel(q);
    const still = new Float32Array(q.rows * q.cols).fill(-1);
    for (const { r, c, b } of q.cells) still[r * q.cols + c] = b;
    expect(Array.from(pose(n, 0, 0))).toEqual(Array.from(still));
    for (const [yaw, pitch] of poses) for (const s of pose(n, yaw, pitch)) expect(s === -1 || (s >= 0 && s <= 1)).toBe(true);
    expect(streamPositions(n)).toHaveLength(q.rows * q.cols);
    expect(reach(n)).toHaveLength(q.rows * q.cols);
  });
});
