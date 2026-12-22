/** The five kinds of word in a portrait. Each takes its own colour under the pointer. */
export type WordKind = "statement" | "name" | "role" | "skill" | "client";

/** The words in reading order, each with its kind. They fill the grid's cells in turn, and loop. */
export type Words = readonly (readonly [string, WordKind])[];

/** One drawn letter: its cell, its strength from 0 to 1, and the colour sets it takes at rest and under the pointer. */
export type Letter = {
  /** The row and the column of its cell. */
  r: number;
  c: number;
  /** Its strength, from the grid: 0 is empty, 1 the darkest; -1 beside the face, where only a turn can draw it. */
  b: number;
  ch: string;
  /** The set its word's kind gives it: 0 ink, 1 the separator's grey, 2 blue, 4 green. */
  set: number;
  /** Its word's kind; null for the separator between words. */
  kind: WordKind | null;
  /** Which word it belongs to, counting every pass through the words; -1 for the separator. */
  w: number;
  /** The colour set it's drawn in at rest. */
  colour: number;
  /** The colour set it takes under the pointer. */
  reveal: number;
};

/** A grid read into its cells: every cell that holds a letter, with its strength from 0 to 1, in reading order. */
export type Grid = { rows: number; cols: number; cells: { r: number; c: number; b: number }[] };
