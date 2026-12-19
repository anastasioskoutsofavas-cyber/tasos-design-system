/*
 * Where every letter goes. The words, in reading order with a separator after each, fill the grid's non-empty cells
 * row by row and loop; a letter is as strong as its cell. Pure: no DOM, so it runs anywhere and is tested on its own.
 */
import type { Letter, WordKind, Words } from "./types.js";

/** What follows every word. */
export const SEP = " · ";
/** Letters fainter than this stay hidden at rest; the pointer brings them back. */
export const CUT = 0.03;
/** The grid's strengths: one base-36 digit a cell, 0 to z; "." is empty. */
const D36 = "0123456789abcdefghijklmnopqrstuvwxyz";
/** The kinds in the order of their colour sets under the pointer. */
export const KINDS: readonly WordKind[] = ["statement", "name", "role", "skill", "client"];
/**
 * Colour sets: 0 ink, 1 the separator's grey, 2 blue, 3 blue mixed with ink, 4 green, 5 green mixed with ink, 6 the
 * action colour; from REVEAL_SET on, each kind's colour under the pointer, in a light tone and then a deep one.
 */
export const REVEAL_SET = 7;
/** Letters stronger than this take their kind's deep tone under the pointer, so the darks hold in colour. */
export const DEEP = 0.6;
const CAT: Record<WordKind, number> = { statement: 0, name: 0, role: 0, skill: 2, client: 4 };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** The words as one stream of letters, with each letter's colour set, kind and word index. */
export type Stream = { text: string; set: number[]; cat: (WordKind | null)[]; inst: number[]; nWords: number };

/** The words in reading order, each followed by the separator, with each letter's colour set, kind and word index. */
export function buildStream(words: Words): Stream {
  let text = "";
  const set: number[] = [];
  const kinds: (WordKind | null)[] = [];
  const inst: number[] = [];
  words.forEach(([w, cat], i) => {
    for (const ch of w) {
      text += ch;
      set.push(CAT[cat] ?? 0);
      kinds.push(cat);
      inst.push(i);
    }
    for (const ch of SEP) {
      text += ch;
      set.push(1);
      kinds.push(null);
      inst.push(-1);
    }
  });
  return { text, set, cat: kinds, inst, nWords: words.length };
}

/** The grid's cells that hold a letter, with their strength from 0 to 1. Every row must be as long as the first. */
export function parseGrid(grid: string): { rows: number; cols: number; cells: { r: number; c: number; b: number }[] } {
  const lines = grid.trim().split("\n");
  const cols = lines[0].length;
  if (lines.some((line) => line.length !== cols)) throw new Error("word-portrait: every row of the grid must be the same length");
  const cells: { r: number; c: number; b: number }[] = [];
  lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const v = line.charAt(c);
      if (v !== ".") cells.push({ r, c, b: D36.indexOf(v) / 35 });
    }
  });
  return { rows: lines.length, cols, cells };
}

/** Colour lives in the mid-tones; the darkest letters stay ink so the face holds. */
export function colourSet(b: number, set: number): number {
  if (set !== 2 && set !== 4) return set;
  const weight = 1 - clamp01((b - 0.45) / 0.35);
  return weight > 0.66 ? set : weight > 0.2 ? set + 1 : 0;
}

/** One entry per drawn letter: the stream fills the non-empty cells in reading order and loops; spaces draw nothing. */
export function layout(grid: string, words: Words): Letter[] {
  if (words.length === 0) throw new Error("word-portrait: give at least one word");
  const S = buildStream(words);
  const g = parseGrid(grid);
  const list: Letter[] = [];
  g.cells.forEach((cell, k) => {
    const p = k % S.text.length;
    const loop = Math.floor(k / S.text.length);
    const ch = S.text[p];
    if (ch === " ") return;
    const kind = S.cat[p];
    const colour = colourSet(cell.b, S.set[p]);
    const reveal = kind ? REVEAL_SET + 2 * KINDS.indexOf(kind) + (cell.b > DEEP ? 1 : 0) : colour;
    list.push({ ...cell, ch, set: S.set[p], kind, w: S.inst[p] < 0 ? -1 : loop * S.nWords + S.inst[p], colour, reveal });
  });
  return list;
}
