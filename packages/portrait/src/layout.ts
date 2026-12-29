/*
 * Where every letter goes. The words, in reading order with a separator after each, fill the grid's non-empty cells
 * row by row and loop; a letter is as strong as its cell. Pure: no DOM, so it runs anywhere and is tested on its own.
 */
import { CELL_ASPECT, type TurnModel } from "./model.js";
import { reach, streamPositions } from "./turn.js";
import type { Grid, Letter, WordKind, Words } from "./types.js";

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

/** Says in the console what it was given and can't use, each once; the rest is drawn all the same. */
function complain(what: string, given: Iterable<unknown>) {
  const all = [...new Set(given)].map((x) => JSON.stringify(x) ?? "undefined");
  if (all.length) console.error(`word-portrait: ${what}: ${all.join(", ")}`);
}

/** The words in reading order, each followed by the separator, with each letter's colour set, kind and word index. */
export function buildStream(words: Words): Stream {
  if (words.length === 0) throw new Error("word-portrait: give at least one word");
  complain(`a word's kind is one of ${KINDS.join(", ")}, not`, words.map(([, kind]) => kind).filter((kind) => !KINDS.includes(kind)));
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

/** A grid's rows, however its lines end. */
const rowsOf = (grid: string) => grid.trim().split(/\r?\n/);

/** The grid's cells that hold a letter, with their strength from 0 to 1. Every row must be as long as the first. */
export function parseGrid(grid: string): Grid {
  const lines = rowsOf(grid);
  const cols = lines[0].length;
  if (lines.some((line) => line.length !== cols)) throw new Error("word-portrait: every row of the grid must be the same length");
  const cells: { r: number; c: number; b: number }[] = [];
  lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const v = line.charAt(c);
      if (v !== ".") cells.push({ r, c, b: D36.indexOf(v) / 35 });
    }
  });
  complain(`the grid's strengths are 0 to 9, then a to z, and "." for empty, not`, grid.replace(/[0-9a-z.\s]/g, ""));
  return { rows: lines.length, cols, cells };
}

/** A grid's width over its height as it is drawn, for keeping its room before it is: a cell is CELL_ASPECT as wide as it is tall. */
export function gridRatio(grid: string): number {
  const lines = rowsOf(grid);
  return (lines[0].length * CELL_ASPECT) / lines.length;
}

/** Colour lives in the mid-tones; the darkest letters stay ink so the face holds. */
export function colourSet(b: number, set: number): number {
  if (set !== 2 && set !== 4) return set;
  const weight = 1 - clamp01((b - 0.45) / 0.35);
  return weight > 0.66 ? set : weight > 0.2 ? set + 1 : 0;
}

/**
 * Whether a letter this strong takes its kind's deep tone under the pointer. Compared as 32-bit floats: a strength
 * comes back from a turn as one, and 21/35, exactly the threshold, must keep the tone it had before the head moved.
 */
export const deepTone = (b: number) => Math.fround(b) > Math.fround(DEEP);

/** The colour sets a letter takes, at rest and under the pointer: they follow its strength, so a turn changes them. */
export function tones(b: number, set: number, kind: WordKind | null): { colour: number; reveal: number } {
  const colour = b < 0 ? 0 : colourSet(b, set);
  return { colour, reveal: kind ? REVEAL_SET + 2 * KINDS.indexOf(kind) + (deepTone(b) ? 1 : 0) : colour };
}

/** One entry per drawn letter: the stream fills the non-empty cells in reading order and loops; spaces draw nothing. */
export function layout(grid: string, words: Words): Letter[] {
  const S = buildStream(words);
  const g = parseGrid(grid);
  const list: Letter[] = [];
  g.cells.forEach((cell, k) => {
    const p = k % S.text.length;
    const loop = Math.floor(k / S.text.length);
    const ch = S.text[p];
    if (ch === " ") return;
    const kind = S.cat[p];
    list.push({ ...cell, ch, set: S.set[p], kind, w: S.inst[p] < 0 ? -1 : loop * S.nWords + S.inst[p], ...tones(cell.b, S.set[p], kind) });
  });
  return list;
}

/**
 * One entry per drawn letter, in reading order, over every cell a turn can draw into. Its letter comes from its place
 * in the stream: the face's k-th cell takes the k-th letter, looping, as the portrait always has, and a cell beside the
 * face carries its row's words on. Its strength at rest is the grid's, -1 outside the face. A space draws nothing.
 */
export function letterList(g: Grid, S: Stream, m: TurnModel, can: Uint8Array = reach(m)): Letter[] {
  const at = streamPositions(m);
  const n = S.text.length;
  const strength = new Float64Array(g.rows * g.cols).fill(-1);
  for (const { r, c, b } of g.cells) strength[r * g.cols + c] = b;
  const out: Letter[] = [];
  for (let i = 0; i < g.rows * g.cols; i++) {
    if (!can[i] && !m.inFace[i]) continue;
    const P = at[i];
    const p = ((P % n) + n) % n;
    const ch = S.text[p];
    if (ch === " ") continue;
    // A word's number: its loop through the stream and its place in it. Above the face's first letter the loop is
    // negative: those words take numbers past any the face uses, so a word is never mistaken for a separator (-1).
    let w = S.inst[p] < 0 ? -1 : Math.floor(P / n) * S.nWords + S.inst[p];
    if (S.inst[p] >= 0 && w < 0) w += 0x40000000;
    out.push({ r: Math.floor(i / g.cols), c: i % g.cols, b: strength[i], ch, set: S.set[p], kind: S.cat[p], w, ...tones(strength[i], S.set[p], S.cat[p]) });
  }
  return out;
}
