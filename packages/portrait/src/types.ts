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

/**
 * A portrait's shape in depth, a digit for every cell of its grid, for a head that is to turn as the solid thing it is.
 * Without one the shape is guessed from the grid alone.
 */
export type Shape = {
  /**
   * The head: how far each of its cells stands in front of the axis the head turns about, a base-36 digit from `back`
   * (0) to `front` (z). "." for every cell that isn't the head's: the body, which keeps still.
   */
  depth: string;
  /** The depths 0 and z stand for, in glyph widths. Behind the axis is negative. */
  back: number;
  front: number;
  /** The column the head turns about, and the row it nods about. */
  col: number;
  row: number;
  /**
   * How far in front of that axis the picture was taken from, in glyph widths, so it turns in its own perspective: in a
   * picture taken close, the nose looms. Left out, it was taken from far away.
   */
  from?: number;
  /**
   * What the head hides at rest and uncovers as it turns, such as the neck behind the jaw: strengths, as the grid's.
   * "." for nothing.
   */
  behind?: string;
  /**
   * Depth of field: how strongly a letter's size follows how near it is. 1 is as the camera saw it from `from`, more is
   * stronger; the face stays sharp and what is behind it goes soft, and its hollows are drawn smaller still. Left out,
   * or 0, every letter is alike.
   */
  lens?: number;
};
