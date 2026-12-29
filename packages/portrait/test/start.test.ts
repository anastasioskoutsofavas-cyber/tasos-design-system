import { describe, expect, it } from "vitest";
import { ambient, preparePortrait, SETTLE } from "../src/engine.js";
import { buildStream, gridRatio, layout, letterList, parseGrid } from "../src/layout.js";
import { modelSteps, turnModel } from "../src/model.js";
import { reach, reachSteps } from "../src/turn.js";
import { bustGrid, bustShape, bustWords } from "./fixtures/bust.js";
import { ringGrid, ringWords } from "./fixtures/ring.js";

// What the portrait does by itself starts as the page opens, so it is over within 5 seconds (WCAG 2.2.2):
// browser/motion.spec.ts checks the picture itself.
describe("the portrait's letters, worked out in short steps (a slow phone isn't held up while it starts)", () => {
  it("works out the head's reach a pose at a time, the five poses as five steps, and comes to the reach worked out at once", () => {
    const m = turnModel(parseGrid(bustGrid));
    const steps = reachSteps(m);
    let pauses = 0;
    let r = steps.next();
    while (!r.done) {
      pauses++;
      r = steps.next();
    }
    expect(pauses).toBe(5);
    expect(Array.from(r.value)).toEqual(Array.from(reach(m)));
  });

  it.each([
    ["guessed from its grid", undefined],
    ["given", bustShape],
    ["given, with its depth of field", { ...bustShape, from: 170, lens: 1.8 }],
  ])("works out the head's shape in steps too, each of its parts one, and comes to the shape worked out at once: %s", (_, shape) => {
    const g = parseGrid(bustGrid);
    const steps = modelSteps(g, shape);
    let pauses = 0;
    let r = steps.next();
    while (!r.done) {
      pauses++;
      r = steps.next();
    }
    expect(pauses).toBeGreaterThanOrEqual(shape?.lens ? 4 : shape ? 3 : 1);
    expect(r.value).toEqual(turnModel(g, shape));
  });

  it("pauses between the head's shape and its poses, and before the letters", async () => {
    let pauses = 0;
    const shape = { ...bustShape, from: 170, lens: 1.8 };
    await preparePortrait(bustGrid, bustWords, async () => {
      pauses++;
    }, () => false, shape);
    let own = 0;
    for (const steps = modelSteps(parseGrid(bustGrid), shape); !steps.next().done; ) own++;
    expect(pauses).toBeGreaterThanOrEqual(own + 5 + 1);
  });

  it("prepares the letters with a pause between steps, as many as the steps, and they are the letters worked out at once", async () => {
    let pauses = 0;
    const p = await preparePortrait(bustGrid, bustWords, async () => {
      pauses++;
    });
    expect(pauses).toBeGreaterThanOrEqual(5);
    const g = parseGrid(bustGrid);
    expect(p?.letters).toEqual(letterList(g, buildStream(bustWords), turnModel(g)));
  });

  it("prepares a head given its shape: the same letters at rest, and the cells its own turn reaches", async () => {
    const p = await preparePortrait(bustGrid, bustWords, async () => {}, () => false, bustShape);
    const g = parseGrid(bustGrid);
    const m = turnModel(g, bustShape);
    expect(p?.letters).toEqual(letterList(g, buildStream(bustWords), m));
    expect(p?.letters.filter((l) => l.b >= 0)).toEqual(layout(bustGrid, bustWords));
  });

  it("stops between steps once it is no longer wanted (the page has moved on)", async () => {
    let pauses = 0;
    const p = await preparePortrait(bustGrid, bustWords, async () => {
      pauses++;
    }, () => pauses >= 2);
    expect(p).toBeNull();
    expect(pauses).toBe(2);
  });

  it.each([
    ["the bust", bustGrid, bustWords],
    ["the ring", ringGrid, ringWords],
  ])("are layout's own letters inside the face: %s", (_, grid, words) => {
    const g = parseGrid(grid);
    const all = letterList(g, buildStream(words), turnModel(g));
    expect(all.filter((l) => l.b >= 0)).toEqual(layout(grid, words));
    // Beside the face, letters wait at no strength for a turn to reach them.
    expect(all.some((l) => l.b < 0)).toBe(true);
  });

  it("reads a grid whose lines end as Windows ends them", () => {
    expect(parseGrid(ringGrid.replaceAll("\n", "\r\n"))).toEqual(parseGrid(ringGrid));
    expect(gridRatio(ringGrid.replaceAll("\n", "\r\n"))).toBe(gridRatio(ringGrid));
  });

  it("refuses to start with nothing to draw, so a picture at rest isn't hidden for it", async () => {
    for (const empty of ["", " \n ", "...\n..."])
      await expect(preparePortrait(empty, ringWords, async () => {}), JSON.stringify(empty)).rejects.toThrow("nothing to draw");
  });

  it("refuses to start with no words", async () => {
    await expect(preparePortrait(ringGrid, [], async () => {})).rejects.toThrow("at least one word");
  });
});

describe("what the portrait does by itself", () => {
  it("is as it always was for the first half of SETTLE: four letters glitch at each tick, the scan at full strength", () => {
    expect(SETTLE).toBe(5000);
    for (let t = 0; t <= SETTLE / 2; t += 50) expect(ambient(t), `${t} ms`).toMatchObject({ glitches: 4, glow: 1 });
  });

  it("then eases out, and from a second before SETTLE starts nothing, so a glitch (half a second at most) and the scan's afterglow are over by it", () => {
    expect(SETTLE).toBe(5000);
    let last = 1;
    for (let t = SETTLE / 2; t <= 4 * SETTLE; t += 50) {
      const a = ambient(t);
      expect(a.glow, `${t} ms`).toBeLessThanOrEqual(last);
      expect(a.glitches, `${t} ms`).toBe(Math.round(4 * a.glow));
      if (t >= SETTLE - 1000) expect(a, `${t} ms`).toMatchObject({ glitches: 0, glow: 0 });
      last = a.glow;
    }
  });

  it("scans once, from just off the first letter, at the pace it always had", () => {
    // The scan's place: the diagonal from the top left (0) to the bottom right (1). Its light reaches 0.13 either side.
    expect(ambient(0).scan).toBeCloseTo(-0.13, 5);
    expect(ambient(7000).scan - ambient(0).scan).toBeCloseTo(1.7, 5);
    // At full strength it has crossed the face's top half; it fades as it crosses the rest.
    expect(ambient(SETTLE / 2).scan).toBeGreaterThan(0.45);
  });
});
