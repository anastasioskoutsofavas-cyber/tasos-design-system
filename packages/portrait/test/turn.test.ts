import { describe, expect, it } from "vitest";
import { sway } from "../src/engine.js";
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

  // One picture of a head has no side to it: turned, its near edge fell in beside the brow. The made-up head's ears are at row 21.
  it("keeps the head's near side when it turns: its edge stays within two letters of its place, down to the ears", () => {
    const edge = (s: Float32Array, r: number, side: 1 | -1) => {
      let c = side < 0 ? 0 : C - 1;
      while (shown(s[r * C + c]) < 0.05) c -= side;
      return c;
    };
    for (const yaw of [-TURN, -TURN / 2, TURN / 2, TURN]) {
      const s = pose(shaped, yaw, 0);
      const side = yaw > 0 ? -1 : 1; // the head's left comes round when it turns right
      for (let r = shaped.top + 4; r <= 20; r++)
        expect(Math.abs(edge(s, r, side) - edge(rest, r, side)), `row ${r} at ${yaw.toFixed(2)}`).toBeLessThanOrEqual(2);
    }
  });

  // A picture's outline can run straight up its side: turned, that was a wall with a hard edge.
  it("rounds a head's near side, however straight its outline is, and fades it to its edge", () => {
    // A block of a head: straight sides from its first row to its last, in one tone, on nothing.
    const block = { rows: 40, cols: 60, cells: [] as { r: number; c: number; b: number }[] };
    for (let r = 2; r < 38; r++) for (let c = 14; c <= 45; c++) block.cells.push({ r, c, b: 0.6 });
    const depth = Array.from({ length: 40 }, (_, r) => Array.from({ length: 60 }, (_, c) => (r >= 2 && r < 38 && c >= 14 && c <= 45 ? "0" : ".")).join("")).join("\n");
    const m = turnModel(block, { depth, back: 6, front: 20, col: 29.5, row: 20 });
    for (const side of [-1, 1]) {
      const s = pose(m, -side * TURN, 0);
      const line = (r: number) => Array.from({ length: 30 }, (_, i) => shown(s[r * 60 + (side < 0 ? i : 59 - i)]));
      const out = (r: number) => 30 - line(r).findIndex((b) => b > 0.02);
      expect(out(15), `over the ears, side ${side}`).toBeGreaterThanOrEqual(out(4) + 2);
      expect(out(15), `over the ears, side ${side}`).toBeGreaterThanOrEqual(out(30) + 1);
      const row = line(15).filter((b) => b > 0.02);
      expect(row[0], `its edge, side ${side}`).toBeLessThan(0.2);
      expect(row[5], `the face, side ${side}`).toBeCloseTo(0.6, 1);
    }
  });

  // The crown's edge, all but nothing there, once stood in front of the hair behind it and left a gap in it.
  it("lets what is behind a fading edge show through it, whichever of the two is drawn first", () => {
    // Two flat pieces over the same letters: one solid, and two letters nearer one that fades from nothing to a third.
    const corners = [0, 1, 2, 3].map((i) => ({ col: i % 2 ? 50 : 10, row: i < 2 ? 5 : 30 }));
    const piece = (z: number, cover: (col: number) => number) => corners.map((c) => ({ ...c, z, cover: cover(c.col) }));
    const [solid, fading] = [piece(0, () => 1), piece(2, (col) => (col === 50 ? 1 / 3 : 0))];
    for (const order of [[solid, fading], [fading, solid]]) {
      const all = order.flat();
      const f = (a: number[]) => Float32Array.from(a);
      const head = {
        col: f(all.map((c) => c.col)),
        row: f(all.map((c) => c.row)),
        z: f(all.map((c) => c.z)),
        b: f(all.map(() => 0.8)),
        cover: f(all.map((c) => c.cover)),
        tris: Int32Array.from([0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6]),
      };
      const s = pose({ ...dotted, behind: new Float32Array(40 * 60).fill(-1), head, side: undefined }, 1e-6, 0);
      for (let c = 12; c <= 48; c++) expect(s[15 * 60 + c], `column ${c}`).toBeCloseTo(0.8, 2);
    }
  });

  const clampTo = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
  /** A made-up head of hair, 40 rows of 70 cells, `wide` out each way: round, or with a flat crown (a `bend` over 2), in the
   *  strengths `tone` gives; with a `lean`, one side is nearer than the other. */
  const hair = (wide: number, bend: number, tone: (r: number, c: number, outermost: boolean) => string, lean = 0) => {
    const [rows, cols] = [40, 70];
    const far = (r: number, c: number) => Math.abs((c - 35) / wide) ** bend + Math.abs((r - 20) / 17.5) ** bend;
    const isHead = (r: number, c: number) => far(r, c) <= 1;
    const outermost = (r: number, c: number) => [-1, 0, 1].some((q) => [-1, 0, 1].some((p) => !isHead(r + q, c + p)));
    const each = (cell: (r: number, c: number) => string) =>
      Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (isHead(r, c) ? cell(r, c) : ".")).join("")).join("\n");
    const depth = each((r, c) => Math.round(clampTo(35 * Math.sqrt(1 - far(r, c)) + lean * (c - 35), 0, 35)).toString(36));
    return turnModel(parseGrid(each((r, c) => tone(r, c, outermost(r, c)))), { depth, back: 6, front: 48, col: 35, row: 20, from: 168 });
  };

  // Hair ends in pale tips: with more hair behind them they are no edge any more, and drew a pale seam in it.
  it.each([["a round crown", 24, 2], ["a flat crown", 21, 4]])("draws no seam where pale tips have the rest of the head behind them: %s", (_, wide, bend) => {
    const m = hair(wide, bend, (r, c, outermost) => (outermost ? "b" : "u"));
    for (const [yaw, pitch] of [[TURN, 0], [-TURN, 0], [0, -TILT], [TURN, -TILT], [-TURN, -TILT]]) {
      const s = pose(m, yaw, pitch);
      const seams: string[] = [];
      for (let r = bend > 2 ? 2 : 5; r <= 20; r++) {
        const row = [...s.slice(r * 70, (r + 1) * 70)].map(shown);
        row.forEach((v, c) => {
          const beside = Math.min(Math.max(...row.slice(0, c + 1)), Math.max(...row.slice(c)));
          if (v < beside - 0.2) seams.push(`row ${r} column ${c}: ${v.toFixed(2)} in ${beside.toFixed(2)}`);
        });
      }
      expect(seams, `at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toEqual([]);
    }
  });

  // The side it is made with is as dark as the hair: on the way round it stood out past the pale tips as a dark rim.
  it.each([["a round crown", 24, 2], ["a flat crown", 21, 4]])("brings the hair behind pale tips in little by little, with no dark rim outside them: %s", (_, wide, bend) => {
    const m = hair(wide, bend, (r, c, outermost) => (outermost ? "7" : "u"));
    const rims: string[] = [];
    for (let a = -8; a <= 8; a++)
      for (let e = -8; e <= 8; e++) {
        const s = pose(m, (a / 8) * TURN, (e / 8) * TILT);
        for (let r = bend > 2 ? 2 : 4; r <= 20; r++) {
          const row = [...s.slice(r * 70, (r + 1) * 70)].map(shown);
          row.forEach((v, c) => {
            const beside = Math.min(Math.max(...row.slice(0, c + 1)), Math.max(...row.slice(c)));
            if (v < beside - 0.15) rims.push(`${a}, ${e}: row ${r} column ${c}: ${v.toFixed(2)} in ${beside.toFixed(2)}`);
          });
        }
      }
    expect(rims.slice(0, 12), `${rims.length} in all`).toEqual([]);
  });

  it("shows the shaded underside of the jaw where the head turns, over its neck, and alike on both sides", () => {
    // A round head in one even light over a pale neck, which goes on behind it.
    const isHead = (r: number, c: number) => ((c - 35) / 18) ** 2 + ((r - 20) / 18) ** 2 <= 1;
    const isNeck = (r: number, c: number) => r >= 28 && r < 48 && Math.abs(c - 35) <= 13;
    const each = (cell: (r: number, c: number) => string) =>
      Array.from({ length: 48 }, (_, r) => Array.from({ length: 71 }, (_, c) => cell(r, c)).join("")).join("\n");
    const m = turnModel(parseGrid(each((r, c) => (isHead(r, c) ? "9" : isNeck(r, c) ? "4" : "."))), {
      depth: each((r, c) => (isHead(r, c) ? Math.round(35 * Math.sqrt(1 - ((c - 35) / 18.5) ** 2 - ((r - 20) / 18.5) ** 2)).toString(36) : ".")),
      behind: each((r, c) => (isHead(r, c) && isNeck(r, c) ? "4" : ".")),
      back: 6, front: 40, col: 35, row: 20, from: 168,
    });
    // Darker than anything the picture has: no letter of it is over 9 of 35.
    const shade = (yaw: number, pitch: number) => {
      const s = pose(m, yaw, pitch);
      return Array.from({ length: 48 * 71 }, (_, i) => i).filter((i) => i >= 28 * 71 && s[i] > 0.3).map((i) => [Math.floor(i / 71), i % 71]);
    };
    const right = shade(TURN, 0);
    expect(right.length, `shaded letters: ${right.join(" ")}`).toBeGreaterThan(8);
    expect(right.reduce((sum, [, c]) => sum + c, 0) / right.length, `on the side that comes round: ${right.join(" ")}`).toBeLessThan(32);
    const [one, other] = [pose(m, TURN, 0), pose(m, -TURN, 0)];
    const apart = one.map((v, i) => (isNeck(Math.floor(i / 71), i % 71) ? Math.abs(shown(v) - shown(other[i - (i % 71) + 70 - (i % 71)])) : 0));
    // A letter on the jaw's very edge may round one way here and the other way there.
    expect(Math.max(...apart), "one side and the other, letter by letter").toBeLessThan(0.1);
    expect(apart.reduce((sum, v) => sum + v, 0) / apart.filter((_, i) => isNeck(Math.floor(i / 71), i % 71)).length, "and overall").toBeLessThan(0.01);
    expect(shade(0, 0), "facing front it is behind the jaw").toEqual([]);
    expect(shade(0, -TILT), "and looking down").toEqual([]);
    // It fades into the neck: a few letters from the jaw the neck is in its own light again.
    const s = pose(m, TURN, 0);
    for (const r of [36, 40, 44]) expect(s[r * 71 + 23], `row ${r}, at the neck's edge`).toBeCloseTo(4 / 35, 1);
  });

  // Each square of its surface is two triangles: split always the same way, one side of a face bent as the other didn't.
  it("turns to the left as it turns to the right: a head alike on both sides gives the same picture, mirrored", () => {
    const m = hair(24, 2, (r, c) => Math.round(18 + 16 * Math.sin(r * 1.7) * Math.cos((c - 35) * 0.9)).toString(36));
    let most = 0;
    for (const [a, e] of [[0.3, 0], [1, 0], [0.6, 1], [1, -1], [0.8, -0.4]]) {
      const [right, left] = [pose(m, a * TURN, e * TILT), pose(m, -a * TURN, e * TILT)];
      for (let r = 0; r < 40; r++) for (let c = 1; c < 70; c++) most = Math.max(most, Math.abs(shown(right[r * 70 + c]) - shown(left[r * 70 + 70 - c])));
    }
    expect(most).toBeLessThan(0.02);
  });

  it("has no crack along the top of a head, where its two sides meet", () => {
    const m = hair(24, 2, () => "u", 0.15);
    for (const [yaw, pitch] of [[TURN, -TILT], [-TURN, -TILT]]) {
      const s = pose(m, yaw, pitch);
      for (let r = 4; r <= 8; r++) {
        const row = [...s.slice(r * 70, (r + 1) * 70)].map(shown);
        const hole = row.findIndex((v, c) => v < Math.min(Math.max(...row.slice(0, c + 1)), Math.max(...row.slice(c))) - 0.1);
        expect(hole, `row ${r} at ${yaw.toFixed(2)}: ${row.map((v) => v.toFixed(2))}`).toBe(-1);
      }
    }
  });

  it("runs the top of a head from one side's light to the other's, with no step between them", () => {
    // Lit from the left: its hair is paler on that side, a little more with every column.
    const m = hair(24, 2, (r, c) => Math.round(12 + (20 * (c - 11)) / 48).toString(36));
    const s = pose(m, 0, -TILT);
    // Its middle, where the two sides meet; the outline fades, on both.
    for (let r = 3; r <= 6; r++)
      for (let c = 32; c < 40; c++) {
        const [a, b] = [s[r * 70 + c - 1], s[r * 70 + c]];
        expect(Math.abs(a - b), `row ${r}, between columns ${c - 1} and ${c}`).toBeLessThan(0.08);
      }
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
  // Followed on the face itself: the side behind it takes its light from the outline, dots and all, and the jaw has its shade.
  const one = (r0: number, c0: number) => ({
    ...turnModel(
      {
        rows: R,
        cols: C,
        cells: g.cells.map(({ r, c }) => ({ r, c, b: egg(r, c) <= 1 && Math.abs(r - r0) <= 1 && Math.abs(c - c0) <= 1 ? 1 : 0 })),
      },
      { ...bustShape, behind: undefined },
    ),
    side: undefined,
    under: undefined,
  });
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
    const model = (from?: number) => ({ ...turnModel({ rows: R, cols: C, cells }, { ...bustShape, behind: undefined, from }), under: undefined });
    const nose = (from?: number) => middle(pose(model(from), TURN, 0)).x;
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

  it.each([
    ["a camera inside the head", { from: bustShape.front }, /from/],
    ["no column to turn about", { col: undefined }, /col/],
    ["a depth that isn't a number", { back: Number.NaN }, /back/],
    ["a front behind its back", { front: bustShape.back - 1 }, /front/],
    ["a front level with its back", { front: bustShape.back }, /front/],
    ["a lens below nothing", { lens: -1 }, /lens/],
    ["a lens without end", { lens: Infinity }, /lens/],
    ["a depth that isn't text", { depth: 12 }, /depth/],
    ["a behind that isn't text", { behind: ["..."] }, /behind/],
    ["a sign that is no digit", { depth: bustShape.depth.replace(/[0-9a-z]/, "?") }, /shape.*\?/],
  ])("refuses %s, and names it", (_, wrong, says) => {
    expect(() => turnModel(g, { ...bustShape, ...wrong } as Shape)).toThrow(says);
  });

  it("makes the jaw's underside of its own row, however narrow the head and close to its grid's sides", () => {
    // Four letters wide, each row another shade, and as wide as its grid or with room beside it.
    const rows = (sign: (r: number) => string, room: number) =>
      Array.from({ length: 24 }, (_, r) => ".".repeat(room) + sign(r).repeat(4) + ".".repeat(room)).join("\n");
    const under = (room: number) => {
      const shape = { depth: rows((r) => (r % 9).toString(), room), back: 0, front: 20, col: 1.5 + room, row: 12 };
      const { b, z } = turnModel(parseGrid(rows((r) => (3 + (r % 5)).toString(), room)), shape).under!;
      return [Array.from(b), Array.from(z)];
    };
    expect(under(0)).toEqual(under(12));
  });

  it("reads a shape set in from the margin, or with spaces at its lines' ends", () => {
    const set = turnModel(g, { ...bustShape, depth: bustShape.depth.split("\n").map((line) => `    ${line}  `).join("\n") });
    expect(Array.from(pose(set, TURN, 0))).toEqual(Array.from(pose(shaped, TURN, 0)));
  });

  it.each([[1, 1], [1, 9], [2, 9], [5, 9], [9, 1]])("draws a head as small as %i by %i, in strengths from 0 to 1", (rows, cols) => {
    const grid = Array.from({ length: rows + 4 }, (_, r) => Array.from({ length: cols + 4 }, (_, c) => (r > 1 && r < rows + 2 && c > 1 && c < cols + 2 ? "k" : ".")).join("")).join("\n");
    const m = turnModel(parseGrid(grid), { depth: grid, back: 0, front: 8, col: 2 + cols / 2, row: 2 + rows / 2 });
    for (const [yaw, pitch] of poses) {
      const s = pose(m, yaw, pitch);
      expect(s.every((v) => v === -1 || (v >= 0 && v <= 1)), `at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBe(true);
      expect(s.some((v) => v > 0)).toBe(true);
    }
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

describe("the sway on a touch screen", () => {
  const steps = Array.from({ length: 400 }, (_, i) => sway(i * 16));

  it("waits until the portrait has faded in, and is over within five seconds", () => {
    for (const t of [0, 700, 1400, 5000, 60000]) expect(sway(t), `${t} ms`).toEqual({ yaw: 0, pitch: 0 });
  });

  it("is seen: near half way to the limit, and it nods with it", () => {
    expect(Math.max(...steps.map((s) => Math.abs(s.yaw))) / TURN).toBeGreaterThan(0.45);
    expect(Math.max(...steps.map((s) => Math.abs(s.pitch))) / TILT).toBeGreaterThan(0.15);
  });

  it("starts and stops gently", () => {
    const speed = steps.slice(1).map((s, i) => (s.yaw - steps[i].yaw) / TURN);
    const push = speed.slice(1).map((v, i) => Math.abs(v - speed[i]));
    expect(Math.max(...push)).toBeLessThan(0.0004);
  });
});
