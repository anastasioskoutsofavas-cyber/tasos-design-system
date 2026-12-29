/*
 * The words on the body that turn over by themselves now and then, as a board of departures does: a word at a time, its
 * letters one after another through a few others to their own, at full strength and sometimes in its kind's colour, and
 * back to rest. Every word has its turn before any has another. Never on the head: the face is there to be looked at. Pure: tested on its own.
 */
import type { TurnModel } from "./model.js";
import type { Letter } from "./types.js";

/** How many letters each one goes through, its own the last. */
export const STEPS = 5;
/** The longest that rolls as one, in cells: a longer phrase rolls by its words. */
export const LONGEST = 30;
const SHORTEST = 3; // in letters: fewer say nothing
const ROLL = 520; // how long a letter rolls (ms), and
const AFTER = 30; // how long after the one to its left it starts
const COME = 220; // how long it takes to come up to full strength, from when it starts,
const STAY = 950; // how long it stays there once it has landed, and
const GO = 460; // how long it takes to go back
/** How long a word this many cells long takes, from its first letter's start to its last one's rest. */
export const rollTime = (cells: number) => (cells - 1) * AFTER + ROLL + STAY + GO;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Where a letter is `t` ms after its word started, `place` cells into it: how far round, 0 to STEPS, and how far up from rest. */
export function reel(t: number, place: number): { turn: number; rise: number } {
  const own = t - place * AFTER;
  const x = Math.min(1, Math.max(0, own / ROLL));
  return { turn: STEPS * (1 - (1 - x) ** 3), rise: ease(own / COME) * (1 - ease((own - ROLL - STAY) / GO)) };
}

/** What a word says: its letters, and a space wherever the stream has one. */
export const nameOf = (word: readonly number[], letters: readonly Letter[]) =>
  word.map((i, k) => (k && letters[i].c - letters[word[k - 1]].c > 1 ? " " : "") + letters[i].ch).join("");

/**
 * The words that may roll, each the places of its letters in `letters`, in reading order: on the body, on one row, and
 * whole. A phrase rolls as one; one too long for that, by its words.
 */
export function rolling(letters: readonly Letter[], m: TurnModel): number[][] {
  const phrases = new Map<number, number[]>();
  letters.forEach((q, i) => {
    if (q.w < 0 || q.b < 0) return;
    const phrase = phrases.get(q.w);
    if (phrase) phrase.push(i);
    else phrases.set(q.w, [i]);
  });
  const at = (i: number) => letters[i].r * m.cols + letters[i].c;
  // How far a phrase goes, in cells of the body and the head, a row's end among them.
  const cells = (phrase: number[]) => phrase.reduce((sum, i, k) => sum + (k && letters[i].r === letters[phrase[k - 1]].r ? letters[i].c - letters[phrase[k - 1]].c : 1), 0);
  const words: number[][] = [];
  // The last one may be cut short by the picture's end.
  for (const phrase of [...phrases.values()].slice(0, -1)) {
    if (cells(phrase) <= LONGEST) {
      words.push(phrase);
      continue;
    }
    let word: number[] = [];
    phrase.forEach((i, k) => {
      word.push(i);
      const next = phrase[k + 1];
      if (next !== undefined && letters[next].r === letters[i].r && letters[next].c === letters[i].c + 1) return;
      // It ends here. At a row's end it is whole if there is a cell left in the row, for its space, or it is the phrase's last.
      const ends = next === undefined || letters[next].r === letters[i].r || m.inFace[at(i) + 1] === 1;
      const starts = word[0] === phrase[0] || m.inFace[at(word[0]) - 1] === 1;
      if (ends && starts) words.push(word);
      word = [];
    });
  }
  return words.filter((word) => word.length >= SHORTEST && word.every((i) => letters[i].r === letters[word[0]].r && m.body[at(i)]));
}

/**
 * Whose turn it is: of the words that can roll now (`free`, their places in `names`), one that has rolled least, at
 * random, so each has its turn before any has another; never the one that has just rolled, unless it is the only one.
 * One that isn't `seen`, which is asked of as few as can be, is passed over, and keeps its turn.
 */
export function turns(names: readonly string[]): (free: readonly number[], seen?: (i: number) => boolean) => number | undefined {
  const had = new Map<string, number>();
  let last = "";
  const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
  return (free, seen = () => true) => {
    let left = [...free];
    while (left.length) {
      const open = [...new Set(left.map((i) => names[i]))];
      const others = open.length > 1 ? open.filter((name) => name !== last) : open;
      const least = Math.min(...others.map((name) => had.get(name) ?? 0));
      const name = any(others.filter((name) => (had.get(name) ?? 0) === least));
      const next = any(left.filter((i) => names[i] === name));
      if (seen(next)) {
        last = name;
        had.set(name, least + 1);
        return next;
      }
      left = left.filter((i) => i !== next);
    }
    return undefined;
  };
}
