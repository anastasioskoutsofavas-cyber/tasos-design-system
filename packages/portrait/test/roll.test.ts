import { describe, expect, it } from "vitest";
import { buildStream, layout, letterList, parseGrid } from "../src/layout.js";
import { turnModel } from "../src/model.js";
import { LONGEST, nameOf, reel, rolling, rollTime, STEPS, turns } from "../src/roll.js";
import { bustGrid, bustShape, bustWords } from "./fixtures/bust.js";

const g = parseGrid(bustGrid);
const m = turnModel(g, bustShape);
const letters = letterList(g, buildStream(bustWords), m);
const words = rolling(letters, m);

describe("the words that roll", () => {
  it("are whole words on the body, on one row, never on the head", () => {
    expect(words.length).toBeGreaterThan(10);
    const head = bustShape.depth.trim().split("\n");
    for (const word of words) {
      const own = word.map((i) => letters[i]);
      expect(new Set(own.map((q) => q.r)).size).toBe(1);
      expect(new Set(own.map((q) => q.w)).size).toBe(1);
      for (const q of own) expect(head[q.r][q.c], `${q.ch} at ${q.r}, ${q.c}`).toBe(".");
      // Whole: nothing of it goes on past either end.
      const beside = (c: number) => letters.some((q) => q.r === own[0].r && q.c === c && q.w === own[0].w && q.b >= 0);
      expect(beside(own[0].c - 1) || beside(own[own.length - 1].c + 1), nameOf(word, letters)).toBe(false);
    }
  });

  it("are all there are: a phrase whole, and a sentence too long to roll by its own words", () => {
    // A wide body and nothing else, in one short phrase and one long one.
    const grid = Array.from({ length: 12 }, () => "k".repeat(90)).join("\n");
    const wide = parseGrid(grid);
    const long = "Bridging the gap between design and development";
    const own = letterList(wide, buildStream([["Lead Design Systems Developer", "role"], [long, "statement"]]), turnModel(wide));
    const model = { ...turnModel(wide), body: new Uint8Array(12 * 90).fill(1) };
    const names = new Set(rolling(own, model).map((word) => nameOf(word, own)));
    expect(names).toContain("Lead Design Systems Developer");
    for (const word of long.split(" ")) expect(names).toContain(word);
    expect(names).not.toContain(long);
  });

  it("are neither a letter or two nor a sentence", () => {
    for (const word of words) {
      expect(word.length).toBeGreaterThanOrEqual(3);
      expect(letters[word[word.length - 1]].c - letters[word[0]].c).toBeLessThan(LONGEST);
    }
  });

  it("are below the neck where the head's shape is guessed", () => {
    const guess = turnModel(g);
    const own = letterList(g, buildStream(bustWords), guess);
    const found = rolling(own, guess);
    expect(found.length).toBeGreaterThan(0);
    for (const word of found) for (const i of word) expect(guess.share[own[i].r]).toBe(0);
  });

  it("are none where there is no body", () => {
    const grid = "zzzzzzzz\nzzzzzzzz";
    const model = turnModel(parseGrid(grid), { depth: grid, back: 0, front: 10, col: 4, row: 1 });
    expect(rolling(layout(grid, bustWords), model)).toEqual([]);
  });
});

describe("whose turn it is", () => {
  const names = ["Ada", "Bea", "Ada", "Cyd", "Dot", "Ada", "Eve"];
  const every = names.map((_, i) => i);

  it("is every word's once, in no set order, before any word's again, and never one's twice running", () => {
    const orders = new Set<string>();
    for (let run = 0; run < 20; run++) {
      const next = turns(names);
      const said = Array.from({ length: 50 }, () => names[next(every)!]);
      for (let k = 0; k < 50; k += 5) expect(new Set(said.slice(k, k + 5)).size, said.join(" ")).toBe(5);
      said.forEach((name, k) => k && expect(name).not.toBe(said[k - 1]));
      orders.add(said.slice(0, 5).join(" "));
    }
    expect(orders.size).toBeGreaterThan(5);
  });

  it("waits for a word that can't roll now, and gives it the next turn it can take", () => {
    const next = turns(names);
    const without = every.filter((i) => names[i] !== "Dot");
    for (let k = 0; k < 9; k++) expect(names[next(without)!]).not.toBe("Dot");
    expect(names[next(every)!]).toBe("Dot");
  });

  it("is no word's when none can, and the only one's when one can", () => {
    const next = turns(names);
    expect(next([])).toBeUndefined();
    expect([next([1]), next([1])]).toEqual([1, 1]);
  });
});

describe("how a letter rolls", () => {
  const way = (place: number) => Array.from({ length: 300 }, (_, k) => reel(k * 10, place));

  it("goes round a few letters and lands on its own, slowing as it does", () => {
    const turns = way(0).map((x) => x.turn);
    expect(turns[0]).toBe(0);
    expect(Math.max(...turns)).toBe(STEPS);
    turns.forEach((t, k) => k && expect(t).toBeGreaterThanOrEqual(turns[k - 1]));
    const landed = turns.indexOf(STEPS);
    expect(turns[5] - turns[0]).toBeGreaterThan(turns[landed] - turns[landed - 5]);
  });

  it("starts after the letter to its left, so a word turns over from its start to its end", () => {
    expect(reel(60, 0).turn).toBeGreaterThan(0);
    expect(reel(60, 10).turn).toBe(0);
  });

  it("comes up, stays to be read and goes back to rest, all of it within three seconds however long the word", () => {
    expect(rollTime(LONGEST)).toBeLessThan(3000);
    expect(reel(rollTime(4) - 30, 3).rise).toBeGreaterThan(0);
    expect(reel(rollTime(4), 3)).toEqual({ turn: STEPS, rise: 0 });
    for (const place of [0, LONGEST - 1]) {
      const rises = way(place).map((x) => x.rise);
      expect(rises[0]).toBe(0);
      expect(rises.filter((x) => x === 1).length).toBeGreaterThan(50); // half a second and more
      expect(rises[rises.length - 1]).toBe(0);
      expect(way(place)[299].turn).toBe(STEPS);
      rises.forEach((x, k) => k && expect(Math.abs(x - rises[k - 1])).toBeLessThan(0.1));
    }
  });

  it("passes over a word that is covered, and gives it its turn once it can be seen", () => {
    const next = turns(["OAK", "ELM", "ASH"]);
    const open = (i: number) => i !== 1;
    const had = Array.from({ length: 6 }, () => next([0, 1, 2], open));
    expect(had).not.toContain(1);
    expect(new Set(had).size).toBe(2);
    expect(next([0, 1, 2])).toBe(1);
    expect(next([0, 1, 2], () => false)).toBeUndefined();
  });
});
