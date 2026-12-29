import { describe, expect, it } from "vitest";
import { parseGrid } from "../src/layout.js";
import { turnModel, type TurnModel } from "../src/model.js";
import { aim, follow, pose, reach, streamPositions, TILT, TURN } from "../src/turn.js";
import type { Shape } from "../src/types.js";
import { bustGrid, bustShape } from "./fixtures/bust.js";
import { ringGrid } from "./fixtures/ring.js";

const g = parseGrid(bustGrid);
const C = g.cols;
const R = g.rows;
/** The bust twice: its shape guessed from the grid alone, and given with it. */
const guessed = turnModel(g);
const shaped = turnModel(g, bustShape);
const both: [string, TurnModel][] = [["guessed", guessed], ["given", shaped]];
// At rest: each face cell's strength, and -1 where no face is drawn.
const rest = new Float32Array(R * C).fill(-1);
for (const { r, c, b } of g.cells) rest[r * C + c] = b;

const headRows = Array.from({ length: guessed.neck - guessed.top + 1 }, (_, i) => guessed.top + i);
/** What a letter shows: nothing where no face is drawn. */
const shown = (s: number) => Math.max(0, s);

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

// Every pose on a grid across the limits, pure turns and pure tilts included, and two that tore once.
const poses: [number, number][] = [[0, -TILT], [-0.9 * TURN, -0.4 * TILT]];
for (let a = -4; a <= 4; a++) for (let e = -4; e <= 4; e++) poses.push([(a / 4) * TURN, (e / 4) * TILT]);

describe("the portrait's turn", () => {
  it("turns at most 15° left and right and 8° up and down, as far as one picture of a head can carry", () => {
    expect(TURN).toBeCloseTo((15 * Math.PI) / 180);
    expect(TILT).toBeCloseTo((8 * Math.PI) / 180);
  });

  it("turns toward the pointer: right moves the face right, left moves it left, up moves it up", () => {
    // A made-up head with one dark dot at its middle: the dot shows where the face's front goes.
    const at = (yaw: number, pitch: number) => {
      const s = pose(dotted, yaw, pitch);
      let best = -1;
      for (let i = 0; i < s.length; i++) if (s[i] > 0.4 && (best < 0 || s[i] > s[best])) best = i;
      return { r: Math.floor(best / 60), c: best % 60 };
    };
    expect(at(0, 0)).toEqual({ r: 16, c: 30 });
    expect(at(TURN, 0).c).toBeGreaterThan(31);
    expect(at(-TURN, 0).c).toBeLessThan(29);
    expect(at(0, TILT).r).toBeLessThan(16);
    expect(at(0, -TILT).r).toBeGreaterThan(16);
  });

  describe.each(both)("with its shape %s", (_, m) => {
    it("at rest is the grid itself, every cell exactly, and -1 where no face is drawn", () => {
      expect(Array.from(pose(m, 0, 0))).toEqual(Array.from(rest));
    });

    it("leaves rest without a jump: a hundredth of a degree changes no letter by half a level", () => {
      for (const [yaw, pitch] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
        const s = pose(m, (yaw * Math.PI) / 18000, (pitch * Math.PI) / 18000);
        let most = 0;
        for (let i = 0; i < s.length; i++) most = Math.max(most, Math.abs(shown(s[i]) - shown(rest[i])));
        expect(most, `${yaw}, ${pitch}`).toBeLessThan(0.5 / 35);
      }
    });

    it("glides: in a slow turn and a slow tilt, under 3% of all the change comes in a jump", () => {
      for (const [yaw, pitch] of [[TURN, 0], [-TURN, 0], [0, TILT], [0, -TILT]]) {
        let last: Float32Array = rest;
        let all = 0;
        let jumps = 0;
        for (let k = 1; k <= 120; k++) {
          const s = pose(m, (yaw * k) / 120, (pitch * k) / 120, new Float32Array(R * C));
          for (let i = 0; i < s.length; i++) {
            const d = Math.abs(shown(s[i]) - shown(last[i]));
            all += d;
            if (d >= 0.2) jumps += d;
          }
          last = s;
        }
        expect(all).toBeGreaterThan(50);
        expect(jumps / all, `${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeLessThan(0.03);
      }
    });

    it("keeps the shoulders still, and the bust's last row on its floor", () => {
      for (const [yaw, pitch] of poses) {
        const s = pose(m, yaw, pitch);
        for (let i = 48 * C; i < s.length; i++) expect(s[i], `cell ${i} at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeCloseTo(rest[i], 5);
      }
    });

    it("turns the features without paling them: the far eye keeps its ink but for its narrowing", () => {
      const ink = (s: Float32Array, from: number, to: number) => {
        let sum = 0;
        for (let r = 14; r <= 22; r++) for (let c = from; c <= to; c++) sum += shown(s[r * C + c]);
        return sum;
      };
      // The whole face's middle rows: turned, it is as dark as it was.
      const front = ink(rest, 20, 67);
      for (const [yaw, pitch] of [[TURN, 0], [-TURN, 0]]) {
        const s = pose(m, yaw, pitch);
        expect(Math.abs(ink(s, 20, 67) / front - 1)).toBeLessThan(0.12);
        // The far eye's darkest letter is as dark as at rest, near enough.
        const [from, to] = yaw > 0 ? [52, 66] : [21, 35];
        let darkest = 0;
        for (let r = 16; r <= 22; r++) for (let c = from; c <= to; c++) darkest = Math.max(darkest, s[r * C + c]);
        expect(darkest).toBeGreaterThan(0.75);
      }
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
  });

  it("leaves no hole in a turned row, between its first and last letter, where the shape is guessed", () => {
    for (const [yaw, pitch] of poses) {
      const s = pose(guessed, yaw, pitch);
      for (let r = guessed.top; r <= guessed.bottom; r++) {
        const drawn = Array.from({ length: C }, (_, c) => s[r * C + c] >= 0);
        const first = drawn.indexOf(true);
        const last = drawn.lastIndexOf(true);
        if (first < 0) continue;
        expect(drawn.slice(first, last + 1).every(Boolean), `row ${r} at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBe(true);
      }
    }
  });

  it("finds the neck where the bust is narrowest, and turns the head alone", () => {
    expect(dotted.neck).toBeGreaterThanOrEqual(29);
    expect(dotted.neck).toBeLessThanOrEqual(32);
    expect(dotted.share[16]).toBe(1);
    expect(dotted.share[39]).toBe(0);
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

describe("a head given its shape", () => {
  /** A plain egg on a pale body, dark dots where its features would be: each is followed as the head turns. */
  const dots = { nose: [24, 43], chin: [33, 43], eye: [19, 53], ear: [21, 26] } as const;
  const egg = (r: number, c: number) => Math.hypot((c - 43.5) / 20, (r - 20) / 17.1);
  const depthOf = (r: number, c: number) => {
    const line = bustShape.depth.split("\n")[r];
    return bustShape.back + (parseInt(line[c], 36) / 35) * (bustShape.front - bustShape.back);
  };
  const one = (r0: number, c0: number) =>
    turnModel(
      {
        rows: R,
        cols: C,
        cells: g.cells.map(({ r, c }) => ({ r, c, b: egg(r, c) <= 1 && Math.abs(r - r0) <= 1 && Math.abs(c - c0) <= 1 ? 1 : 0 })),
      },
      { ...bustShape, behind: undefined },
    );
  /** Where a dot is: the middle of its ink. */
  const middle = (s: Float32Array) => {
    let ink = 0;
    let x = 0;
    let y = 0;
    for (let i = 0; i < s.length; i++) {
      const b = shown(s[i]);
      ink += b;
      x += b * (i % C);
      y += b * Math.floor(i / C);
    }
    return { x: x / ink, y: y / ink };
  };

  it.each(Object.entries(dots))("turns as one solid piece: the %s goes where a solid head's would", (_, [r, c]) => {
    const m = one(r, c);
    // As the camera saw it: what stands in front looks larger, by as much as it is nearer.
    const near = (depth: number) => 1 / (1 - depth / bustShape.from!);
    for (const [yaw, pitch] of [[TURN, 0], [-TURN / 2, 0], [0, TILT], [0, -TILT], [TURN / 2, TILT / 2]]) {
      // Each of the dot's nine cells, as a point of a solid head; the dot is in their middle.
      const at = { x: 0, y: 0 };
      for (let q = r - 1; q <= r + 1; q++)
        for (let p = c - 1; p <= c + 1; p++) {
          const z = depthOf(q, p);
          const X = (p - bustShape.col) / near(z);
          const Y = (q - bustShape.row) / 0.62 / near(z);
          const x1 = X * Math.cos(yaw) + z * Math.sin(yaw);
          const z1 = -X * Math.sin(yaw) + z * Math.cos(yaw);
          const y1 = Y * Math.cos(pitch) - z1 * Math.sin(pitch);
          const s = near(Y * Math.sin(pitch) + z1 * Math.cos(pitch));
          at.x += (bustShape.col + x1 * s) / 9;
          at.y += (bustShape.row + y1 * s * 0.62) / 9;
        }
      const got = middle(pose(m, yaw, pitch));
      expect(Math.abs(got.x - at.x), `across at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeLessThan(0.6);
      expect(Math.abs(got.y - at.y), `down at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeLessThan(0.5);
    }
  });

  it("turns in its picture's own perspective: taken close, the nose goes farther than from far away", () => {
    const [r, c] = dots.nose;
    const cells = g.cells.map((q) => ({ ...q, b: Math.abs(q.r - r) <= 1 && Math.abs(q.c - c) <= 1 ? 1 : 0 }));
    const nose = (from?: number) => middle(pose(turnModel({ rows: R, cols: C, cells }, { ...bustShape, behind: undefined, from }), TURN, 0)).x;
    expect(nose(120) - nose()).toBeGreaterThan(1.5);
    expect(nose(1e6)).toBeCloseTo(nose(), 2);
  });

  it("uncovers what is behind it, in its own strength, and keeps the body beside it as it is", () => {
    // Looking up, the chin leaves the neck's first rows; looking ahead they are the face's.
    const up = pose(shaped, 0, TILT);
    const under = 37 * C + 43;
    expect(rest[under]).not.toBeCloseTo(12 / 35, 2);
    expect(up[under]).toBeCloseTo(12 / 35, 5);
    // The neck beside the chin was never the head's.
    expect(up[39 * C + 43]).toBeCloseTo(rest[39 * C + 43], 5);
  });

  it("passes in front of the body: looking down, the chin covers the neck", () => {
    const down = pose(shaped, 0, -TILT);
    const neck = 38 * C + 43;
    // The neck is darker than the chin's skin.
    expect(rest[neck]).toBeGreaterThan(rest[neck - C] + 0.1);
    expect(down[neck]).toBeLessThan(rest[neck] - 0.05);
  });

  it("refuses a shape that isn't its grid's, and says so", () => {
    const short: Shape = { ...bustShape, depth: bustShape.depth.split("\n").slice(1).join("\n") };
    expect(() => turnModel(g, short)).toThrow(/shape.*54 rows of 88/);
    expect(() => turnModel(g, { ...bustShape, behind: "..." })).toThrow(/shape.*54 rows of 88/);
  });

  it("reads a shape whose lines end as Windows ends them", () => {
    const windows = turnModel(g, { ...bustShape, depth: `\r\n${bustShape.depth.replaceAll("\n", "\r\n")}\r\n`, behind: bustShape.behind!.replaceAll("\n", "\r\n") });
    expect(Array.from(pose(windows, TURN, TILT / 2))).toEqual(Array.from(pose(shaped, TURN, TILT / 2)));
  });

  it("with no head in it keeps still, whatever the pose", () => {
    const m = turnModel(g, { ...bustShape, depth: bustShape.depth.replace(/[^\n]/g, "."), behind: undefined });
    expect(Array.from(pose(m, TURN, TILT))).toEqual(Array.from(rest));
  });
});

describe("where the head faces", () => {
  // A head right of centre and high up, as on a wide screen: 1000 across a window of 1440, 300 down one of 900.
  const head = { x: 1000, y: 300 };
  const view = { width: 1440, height: 900 };
  const at = (x: number, y: number) => aim(x, y, head, view);

  it("is the pointer, and all the way at the window's farther edge", () => {
    expect(at(1000, 300)).toEqual({ yaw: 0, pitch: 0 });
    expect(at(0, 300).yaw).toBeCloseTo(-TURN);
    expect(at(1000, 900).pitch).toBeCloseTo(-TILT);
    expect(at(1100, 300).yaw).toBeGreaterThan(0);
    expect(at(1000, 200).pitch).toBeGreaterThan(0);
  });

  it("takes as much pointer on one side as on the other, however far off centre the head is", () => {
    for (const d of [20, 100, 300, 440]) expect(at(1000 + d, 300).yaw).toBeCloseTo(-at(1000 - d, 300).yaw, 10);
    for (const d of [20, 100, 300]) expect(at(1000, 300 + d).pitch).toBeCloseTo(-at(1000, 300 - d).pitch, 10);
  });

  it("turns well over half way at the nearer edge, and slows toward the limit instead of stopping at it", () => {
    expect(at(1440, 300).yaw / TURN).toBeGreaterThan(0.55);
    const step = (x: number) => at(x, 300).yaw - at(x - 50, 300).yaw;
    expect(step(100)).toBeGreaterThan(0);
    expect(step(100)).toBeLessThan(step(1000) / 3);
  });

  it("never passes the limits, past the window or with the head scrolled away above it", () => {
    expect(at(-5000, -4000).yaw).toBeCloseTo(-TURN);
    expect(at(-5000, -4000).pitch).toBeCloseTo(TILT);
    const gone = aim(700, 450, { x: 1000, y: -200 }, view);
    expect(gone.pitch).toBeGreaterThanOrEqual(-TILT);
    expect(gone.pitch).toBeLessThan(0);
  });
});

describe("how the head follows", () => {
  /** The way from 0 to 1, a frame at a time; what it has done after each. */
  const run = (frame: number, seconds: number) => {
    const s = { at: 0, speed: 0 };
    return Array.from({ length: Math.round(seconds / frame) }, () => {
      follow(s, 1, frame);
      return s.at;
    });
  };

  it("starts softly, is half way in about a tenth of a second and there in about three, with a trace of overshoot", () => {
    const way = run(0.001, 1);
    expect(way[15]).toBeLessThan(0.03); // the first frame of 60 a second
    const half = way.findIndex((x) => x >= 0.5);
    expect(half).toBeGreaterThan(90);
    expect(half).toBeLessThan(140);
    const most = Math.max(...way);
    expect(most).toBeGreaterThan(1.001);
    expect(most).toBeLessThan(1.03);
    expect(way.slice(320).every((x) => Math.abs(x - 1) < 0.05)).toBe(true);
  });

  it("goes the same way however fast the screen draws", () => {
    const fine = run(0.001, 0.4);
    for (const frame of [1 / 120, 1 / 60, 1 / 30, 0.1]) {
      const way = run(frame, 0.4);
      way.forEach((x, k) => {
        const same = fine[Math.round((k + 1) * frame * 1000) - 1];
        if (same !== undefined) expect(Math.abs(x - same), `${frame} at ${k}`).toBeLessThan(0.01);
      });
    }
  });

  it("asked elsewhere on the way, goes on from where it is and as fast as it was going", () => {
    const s = { at: 0, speed: 0 };
    for (let k = 0; k < 6; k++) follow(s, 1, 1 / 60);
    const before = { ...s };
    follow(s, -1, 0.001);
    expect(Math.abs(s.at - before.at)).toBeLessThan(0.01);
    expect(Math.abs(s.speed - before.speed)).toBeLessThan(0.6);
  });
});
