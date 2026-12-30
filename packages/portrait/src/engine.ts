/*
 * The engine: draws a portrait in words on a canvas. Every letter is drawn at one weight: its strength, from the
 * grid, is its shade alone. At rest it keeps to the page's one colour. Motion: an intro decode, quiet glitches, a
 * diagonal scan, and a reveal under the pointer: the words around it come up to full strength in a colour for each
 * kind of word, and the word it is on turns the action colour. The head turns toward the pointer, anywhere on the page,
 * under letters that keep their places (model.ts, turn.ts), and are larger and sharper the nearer they are, if its shape
 * asks for it (lens.ts). Asked to (roll), words turn over now and then (roll.ts). On touch screens it sways slowly by
 * itself. What it does by itself is over within 5 seconds (SETTLE): then it is still, and draws nothing until the
 * pointer asks it to. The words that roll do so again once the pointer, having moved, has rested a second, and for 5
 * seconds at most. Under prefers-reduced-motion: one still frame, facing front.
 * Its style is read from CSS custom properties on the canvas: the weight (--portrait-weight), the colours at rest
 * (--ink --ink-3 --blue --green --action --paper) and under the pointer (REVEAL). Canvas 2D, a pre-drawn glyph atlas,
 * DPR capped at 2, and it draws only while on screen and the tab is visible. As it opens, and on a slow computer, only
 * what changes is drawn again, its letters mixed in memory (ink.ts). No dependencies.
 */
import { DEFAULT_COLOURS, resolveColour, REVEAL } from "./colour.js";
import { buildStream, CUT, KINDS, letterList, parseGrid, tones, type Stream } from "./layout.js";
import { mixIn, packed, readsTrue, type Mask, type Pixels } from "./ink.js";
import { BLUR, lensOf, MOST, SIZES, sizesOf, SOFTEST } from "./lens.js";
import { CELL_ASPECT, modelSteps, turnModel, type TurnModel } from "./model.js";
import { nameOf, reel, rolling, rollTime, STEPS, turns as takeTurns } from "./roll.js";
import { aim, follow, pose, reachSteps, TILT, TURN, type Moving } from "./turn.js";
import type { Grid, Letter, Shape, Words } from "./types.js";

/** The font the letters are drawn in, unless the options name another. */
export const DEFAULT_FONT = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
/** The weight, unless the page sets --portrait-weight or the options name one. */
const DEFAULT_WEIGHT = "400";
const WEIGHT_VAR = "--portrait-weight";
const SCRAMBLE = "01#*+=-:/<>{}[]%$&ABCDEFGHKMNOPRSTUVXZ";
const LETTERS = SCRAMBLE.indexOf("A"); // where its letters start: a word that rolls goes through these alone
const DEEP_SHARE = 0.6; // the deep tone on a light page: this share of the colour, the rest ink
const INTRO = 1400; // how long it takes to fade in (ms)
const SWAY = [0.55, 0.25]; // how far it sways on a touch screen, turned and tilted: shares of their limits
// What tells that the visitor is at the pointer: the mouse, its wheel, a finger. Not a scroll, which the page may make itself.
const HERE = ["pointermove", "pointerdown", "wheel", "touchmove"] as const;
const NEAR = 0.0004; // the head this close to where it was asked to face (radians) is there
// The sway starts by itself, so it is over within 5 seconds (WCAG 2.2.2): facing front by SETTLE (ms), and still from
// then on.
export const SETTLE = 5000;
// So are the glitches and the scan: as they were for the first half of SETTLE, then
// fading, and gone a second before it, so the last glitch (half a second at most) and the letters the scan lit are
// back at rest by SETTLE (ambient).
const SCAN = 7000; // the scan's pace, as it always had: 1.7 diagonals in this long (ms)
const PAUSE = 1000; // how long the pointer has rested when words start to roll (ms): for SETTLE, and then it is still
const FEWEST = 8; // words there are to be seen, or none rolls: a few in a strip beside what covers the rest look like a fault
const ROLLS = 3; // the words that roll at once, at most, and
const ROLL_EVERY = [420, 1100]; // how long after one starts the next may (ms), the least and the most
const ROLL_COLOUR = 0.35; // how many of them take their colour
const ROLL_STRONG = 0.92; // how strong they come up
const GLITCHES = 4; // the letters that glitch at each tick, every 110 ms
const COVERED = 250; // how often it looks whether anything else of the page covers it all (ms); while it does, no more is drawn than that
const ROWS = 3; // the rows of letters it makes a frame, at most: all at once would hold a slow phone up for half a second
const LATE = [40, 1000]; // a frame this long after the last (ms) is late, unless it is a tab come back to, and after
const SLOW = 3; // this many in a row the computer is slow: most often its browser draws without a graphics card
const MAKING = 4; // and this long at most (ms), unless one takes longer: a slow computer makes fewer
const PIECE = [6, 4]; // the picture is drawn again in pieces of this many columns and lines, those where something changed, and
const WHOLE = 0.6; // all of it at once when more of them than this share have: a letter at a piece's edge is drawn for both
const LEVELS = 64; // a letter is painted again once its strength is another of this many: a step too small to see, and at rest all are exact
const BLUR_COPIES = 12; // drawn as this many faint copies in a disc: a canvas has no blur of its own in every browser
const JUMP = 0.1; // a letter the turn changes by more than this at once, as a fold of the head passes it, eases there, and
const CATCH_UP = 0.35; // this much of the way a frame
const STILL = 0.02; // a letter this close to the strength it is going to is there: a few of the screen's 256 steps

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Where the head faces on a touch screen, with no pointer to follow, t ms after it starts: once the portrait has faded
 * in it turns slowly to one side and back, as a person sitting for a portrait shifts.
 */
export function sway(t: number): { yaw: number; pitch: number } {
  if (t <= INTRO || t >= SETTLE) return { yaw: 0, pitch: 0 };
  const way = Math.sin((Math.PI * (t - INTRO)) / (SETTLE - INTRO)) ** 2;
  return { yaw: SWAY[0] * TURN * way, pitch: SWAY[1] * TILT * way };
}

/**
 * What the portrait does by itself, t ms after it starts: the letters that glitch at each tick, how strong the scan's
 * light is (0 to 1), and where the scan is on the diagonal, 0 the top left and 1 the bottom right; its light reaches
 * 0.13 either side. One pass, from just off the first letter.
 */
export function ambient(t: number) {
  const glow = 1 - smooth(SETTLE / 2, SETTLE - 1000, t);
  return { glitches: Math.round(GLITCHES * glow), glow, scan: (t / SCAN) * 1.7 - 0.13 };
}

/** Letters ready to copy: on a canvas, each in a box `w` by `h`, `size` times as large as their line. */
type Sheet = { on: HTMLCanvasElement; w: number; h: number; size: number };

/** How light a six-digit hex colour is, from 0 (black) to 1 (white). */
const lightness = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0) / 765;

/** Mixes two six-digit hex colours; t is the share of b. */
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let o = 0;
  for (let s = 16; s >= 0; s -= 8) {
    const x = (pa >> s) & 255;
    const y = (pb >> s) & 255;
    o |= Math.round(x + (y - x) * t) << s;
  }
  return "#" + ("00000" + o.toString(16)).slice(-6);
}

/**
 * Calls `redraw` whenever the page may have turned light or dark: <html>'s data-theme or class changes, or the
 * system's colour scheme does. Returns the unsubscribe.
 */
export function watchPageTheme(redraw: () => void): () => void {
  const mo = new MutationObserver(redraw);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", redraw);
  return () => {
    mo.disconnect();
    scheme.removeEventListener("change", redraw);
  };
}

export type PortraitOptions = {
  /** Rows of base-36 strengths, one digit a cell, "." for empty; every row the same length. */
  grid: string;
  /** The words, in reading order, each with its kind. */
  words: Words;
  /** The head's shape in depth, made for the grid. Without one it is guessed from the grid. */
  shape?: Shape;
  /** How strong the portrait is at rest, 0 to 1; it comes up to full strength under the pointer. Default 1. */
  light?: number;
  /** What listens for the pointer, when the canvas sits behind other content. Default: the canvas. */
  pointerTarget?: HTMLElement;
  /** Called once, after the first frame. */
  onFirstDraw?: () => void;
  /** The CSS font family list. Default: JetBrains Mono, then the system's monospace fonts. */
  font?: string;
  /** The weight, where the page sets no --portrait-weight. Default 400. */
  weight?: string;
  /** Whether the head turns toward the pointer, and sways on a touch screen. Default true. */
  turn?: boolean;
  /**
   * Whether words turn over by themselves now and then, some in their kind's colour: in the first 5 seconds, and for 5 each
   * time the pointer has moved and then rested for a second. Default false.
   */
  roll?: boolean;
  /** The letters, worked out already (preparePortrait); without them they are worked out here, all at once. */
  prepared?: Prepared;
  /** How the portrait hears that the page turned light or dark. Default: watchPageTheme. */
  watchTheme?: (redraw: () => void) => () => void;
};

/** What the portrait works out before it can draw: the grid, the word stream, the head's shape and the letters. */
export type Prepared = { grid: Grid; stream: Stream; model: TurnModel; letters: Letter[] };

/** What can change on a portrait that is drawn, without starting it again: what isn't named stays as it is. */
export type PortraitChange = Pick<PortraitOptions, "light" | "turn" | "roll" | "pointerTarget">;

export type Portrait = { destroy: () => void; set: (change: PortraitChange) => void };

/** How strong at rest: 0 to 1, and full strength for anything that isn't a number. */
const lightOf = (light: number | undefined) => (typeof light === "number" && Number.isFinite(light) ? Math.min(1, Math.max(0, light)) : 1);

/**
 * Works the portrait's letters out a step at a time, pausing after each: the head's shape, part by part, each of the five
 * poses that find where a turn can draw, then the letters. On a slow phone that is several short tasks the page can paint
 * between, not one long one that holds it up. Null once `stop` says it is no longer wanted.
 */
export async function preparePortrait(
  grid: string,
  words: Words,
  pause: () => Promise<void>,
  stop: () => boolean = () => false,
  shape?: Shape,
): Promise<Prepared | null> {
  const g = parseGrid(grid);
  if (!g.cells.length) throw new Error("word-portrait: the grid has nothing to draw");
  const stream = buildStream(words);
  // What the steps come to, or undefined once it isn't wanted.
  const taken = async <T>(steps: Generator<void, T>) => {
    for (;;) {
      await pause();
      if (stop()) return undefined;
      const r = steps.next();
      if (r.done) return r.value;
    }
  };
  const model = await taken(modelSteps(g, shape));
  const can = model && (await taken(reachSteps(model)));
  return can ? { grid: g, stream, model, letters: letterList(g, stream, model, can) } : null;
}

export function createWordPortrait(canvas: HTMLCanvasElement, opts: PortraitOptions): Portrait {
  let light = lightOf(opts.light);
  let target = opts.pointerTarget ?? canvas;
  const font = opts.font ?? DEFAULT_FONT;
  const family = font.split(",")[0].trim();
  const ctx = canvas.getContext("2d")!;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  const S = opts.prepared?.stream ?? buildStream(opts.words);
  const g = opts.prepared?.grid ?? parseGrid(opts.grid);
  const R = g.rows;
  const C = g.cols;
  const model = opts.prepared?.model ?? turnModel(g, opts.shape);

  // One entry per drawn letter, over every cell the head can turn into; outside the face a letter has no strength.
  const list = opts.prepared?.letters ?? letterList(g, S, model);
  const N = list.length;
  const base = new Float32Array(N);
  const cur = new Float32Array(N);
  const glyph = new Uint16Array(N);
  const setIx = new Uint8Array(N);
  const revealIx = new Uint8Array(N); // the set a letter takes under the pointer; a separator keeps its grey
  const word = new Int32Array(N);
  const over = new Int16Array(N).fill(-1);
  const overUntil = new Float64Array(N);
  const nextFlip = new Float64Array(N);
  const delay = new Float32Array(N);
  const col = new Uint16Array(N);
  const row = new Uint16Array(N);
  const late = new Uint8Array(N); // 1 while it catches up with a turn that changed it by a JUMP
  const lift = new Float32Array(N); // eased 0..1: how far the pointer brings a letter up to full strength
  const cell = new Int32Array(N); // each letter's cell: row * cols + col
  const set0 = new Uint8Array(N); // its colour set in the stream
  const glyphs = [...new Set([...S.text.replace(/ /g, ""), ...SCRAMBLE])];
  const gIndex: Record<string, number> = {};
  glyphs.forEach((ch, j) => (gIndex[ch] = j));
  // A letter's colour follows its strength: colour in the mid-tones, the deep tone of its kind for the face's darks.
  const tone = (i: number, b: number) => {
    const to = tones(b, set0[i], list[i].kind);
    setIx[i] = to.colour;
    revealIx[i] = to.reveal;
  };
  list.forEach((q, i) => {
    base[i] = q.b;
    glyph[i] = gIndex[q.ch];
    col[i] = q.c;
    row[i] = q.r;
    word[i] = q.w;
    cell[i] = q.r * C + q.c;
    set0[i] = q.set;
    tone(i, q.b);
    delay[i] = (q.r / R) * 750 + Math.random() * 260;
  });

  // The lens, if the shape asks for one: how near each cell is, and what that makes of the letter there.
  const lens = lensOf(opts.shape);
  const sizes = lens && sizesOf(lens, opts.shape!);
  const [depth, hollow] = lens ? [new Float32Array(R * C), new Float32Array(R * C)] : [];
  const sizeIx = new Uint8Array(N);
  const softs = new Uint8Array(N);
  const inks = new Float32Array(N).fill(1);
  function look() {
    if (!lens || !sizes || !depth || !hollow) return;
    for (let i = 0; i < N; i++) {
      const like = lens(depth[cell[i]], hollow[cell[i]]);
      sizeIx[i] = sizes.of(like.size);
      softs[i] = like.soft;
      inks[i] = like.ink;
    }
  }

  // The sheet: a row for each colour set, written once a letter needs it, all sharp. Each size has rows of its own besides
  // (one size, without a lens), sharp or as soft as a letter at rest is there, each made once it is asked for: so a letter
  // is a plain copy, however large it is. Each row's letters have a box that fits them: what a copy costs is its pixels.
  let sheet: Sheet;
  let written = 0; // the sheet's rows that are, a bit each
  let sets: string[] = []; // the rows' colours
  let same: number[] = []; // for each of them, the first of its colour: the site may show several kinds of word alike
  // Each on a canvas of its own: one more row on a canvas already drawn from costs a copy of all of it.
  let own: ((Sheet & { mask?: Mask }) | undefined)[] = [];
  const asked = new Set<number>(); // the rows asked for and not made yet
  let dpr = 1;
  let cw = 0;
  let chh = 0;
  let W = 0;
  const colors: Record<string, string> = {};
  let weight = opts.weight ?? DEFAULT_WEIGHT;
  let destroyed = false;
  // The columns the screen shows, any part of them: on a phone the portrait is wider than the screen, and a letter
  // wholly off it isn't drawn. Its strength still moves, so it is right the moment it comes into view.
  let firstCol = 0;
  let lastCol = C - 1;
  let pointer: { x: number; y: number } | null = null;
  let hot = -1;
  let visible = true;
  let raf = 0;
  let t0 = 0;
  let lastDraw = 0;
  let introUntil = 0;
  let nextGlitch = 0;
  let drawn = false;
  // The pieces to draw again: a letter needs it only when it is no longer painted as it was.
  const signs = new Uint16Array(N); // the sign each shows
  const painted = new Int32Array(N); // how it was painted last (likeness)
  const [across, down] = [Math.ceil(C / PIECE[0]), Math.ceil(R / PIECE[1])];
  const pieces = new Uint8Array(across * down); // 1 where something changed
  let spill = [1, 1]; // how many cells beside its own a letter's ink can reach, across and down
  let edges = [[0], [0]]; // where the pieces meet, on the canvas's own pixels: from left to right, and from the top down
  let whole = true; // the next frame draws all of it
  let before = 0; // when the loop's last frame came
  let behind = 0; // how many have come late in a row
  // As it opens, and for good on a slow computer, letters are mixed in memory (ink.ts) and only what changes is drawn
  // again: a page that opens has more to do than this. Once it has rested it is drawn whole, a graphics card's quicker way.
  let mixes = false;
  const reads = readsTrue();
  let mixed: Pixels | undefined; // the picture so far, in memory, while it moves
  let inkOf: number[] = []; // the rows' colours, as the picture's pixels
  let paper = 0;
  let still = false; // nothing left to change: the loop has stopped asking for frames until something wakes it
  let ended = false; // what it does by itself is over: SETTLE has passed since it started
  // The turn: the pose drawn, where the pointer asks the head to face, and the pose the letters were last set from.
  const turned = new Float32Array(R * C);
  let turns = opts.turn !== false;
  const touch = window.matchMedia("(hover: none)");
  const sways = () => turns && touch.matches;
  const yaw: Moving = { at: 0, speed: 0 };
  const pitch: Moving = { at: 0, speed: 0 };
  let aimYaw = 0;
  let aimPitch = 0;
  let shownYaw = 0;
  let shownPitch = 0;
  let lastStep = 0;
  let aimAt: { x: number; y: number } | null = null; // the pointer's last place, not yet turned into an aim

  // The words that roll: which are at it and since when, where each of their letters is, and until when more may start.
  let rolls = opts.roll === true;
  let words: number[][] | null = null;
  let whose = takeTurns([]);
  let boards: { word: number[]; since: number }[] = [];
  const round = new Float32Array(N); // how far round each letter is, 0 to STEPS
  const rise = new Float32Array(N); // and how far up from its rest, 0 to 1
  const tint = new Uint8Array(N); // the set of its kind's colour, if it takes it: the light tone, however strong it is at rest
  let rollFrom = 0;
  let rollUntil = 0;
  let nextRoll = 0;
  let enough: boolean | null = null; // whether there are words enough to be seen, once it has looked
  let last = { x: -1, y: -1 }; // where the pointer was
  let covered = false; // something else of the page covers all of it that is on the screen,
  let lookedAt = -Infinity; // as it was when it last looked
  let calm = false; // nothing but the rolling words changed in the last frame: until something else does, only they are drawn

  /**
   * Whether it may move. Asking can be how a change is found out: once it has been asked, a browser may take the change for
   * known and send no event. So whoever hears of it first, it starts again as it now should: still, or moving.
   */
  let moves = !mq.matches;
  const motionOn = () => {
    const on = !mq.matches;
    if (on !== moves) {
      moves = on;
      queueMicrotask(() => destroyed || replay());
    }
    return on;
  };
  const rest = (b: number) => (b >= CUT ? b : 0);
  const turning = () => aimYaw !== yaw.at || aimPitch !== pitch.at || yaw.speed !== 0 || pitch.speed !== 0;
  const face = (y: number, p: number) => {
    yaw.at = y;
    pitch.at = p;
    yaw.speed = pitch.speed = 0;
  };

  /** Moves the head toward where it's asked to face and, once it has moved, sets each letter's strength from the pose. */
  function turn(now: number, atOnce: boolean) {
    // Its turn off, it is at the front, or on its way back there.
    if (!turns && !turning() && yaw.at === shownYaw && pitch.at === shownPitch) return;
    const dt = Math.min(0.1, Math.max(0, now - lastStep) / 1000);
    lastStep = now;
    if (sways()) {
      ({ yaw: aimYaw, pitch: aimPitch } = sway(now - t0));
      face(aimYaw, aimPitch);
    } else {
      if (aimAt) {
        // Once a frame at most, and only while the portrait is drawn: where the head is on the screen now.
        const r = canvas.getBoundingClientRect();
        const head = { x: r.left + ((model.cx + 0.5) / C) * r.width, y: r.top + ((model.cy + 0.5) / R) * r.height };
        ({ yaw: aimYaw, pitch: aimPitch } = aim(aimAt.x, aimAt.y, head, { width: window.innerWidth, height: window.innerHeight }));
        aimAt = null;
      }
      if (atOnce) face(aimYaw, aimPitch);
      follow(yaw, aimYaw, dt);
      follow(pitch, aimPitch, dt);
      // Close enough, and all but stopped: there exactly, so facing front again is the portrait itself, letter for letter.
      const off = Math.abs(aimYaw - yaw.at) + Math.abs(aimPitch - pitch.at);
      if (off < NEAR && Math.abs(yaw.speed) + Math.abs(pitch.speed) < 10 * NEAR) face(aimYaw, aimPitch);
    }
    if (yaw.at === shownYaw && pitch.at === shownPitch) return;
    // Arrived where it was asked to face, or the sway over: set exactly there, however small the last step.
    const arrived = (!sways() || now - t0 >= SETTLE) && !turning();
    if (!arrived && Math.abs(yaw.at - shownYaw) + Math.abs(pitch.at - shownPitch) < NEAR) return;
    shownYaw = yaw.at;
    shownPitch = pitch.at;
    pose(model, shownYaw, shownPitch, turned, depth, hollow);
    look();
    for (let i = 0; i < N; i++) {
      const b = turned[cell[i]];
      if (b === base[i]) continue;
      // The letter keeps whatever lifts it now (the scan, the pointer) and takes the new strength under it at once.
      if (Math.abs(rest(b) - rest(base[i])) > JUMP) late[i] = 1;
      else cur[i] = Math.max(0, cur[i] + rest(b) - rest(base[i]));
      base[i] = b;
      tone(i, b);
    }
  }

  /** The letters' sizes and focus with the head facing front. */
  function lookFront() {
    if (!lens) return;
    pose(model, 0, 0, turned, depth, hollow);
    look();
  }

  /** Facing front: every letter back at the grid's own strength. */
  function faceFront() {
    face(0, 0);
    aimYaw = aimPitch = shownYaw = shownPitch = 0;
    lookFront();
    list.forEach((q, i) => {
      base[i] = q.b;
      tone(i, q.b);
    });
  }

  function buildAtlas() {
    const cs = getComputedStyle(canvas);
    for (const k of Object.keys(DEFAULT_COLOURS)) colors[k] = resolveColour(cs.getPropertyValue(k), DEFAULT_COLOURS[k]);
    weight = cs.getPropertyValue(WEIGHT_VAR).trim() || opts.weight || DEFAULT_WEIGHT;
    const ink = colors["--ink"];
    // Set 6 is the highlighted word's: its letters in the action colour, as the page highlights everything.
    sets = [ink, colors["--ink-3"], colors["--blue"], mix(ink, colors["--blue"], 0.5), colors["--green"], mix(ink, colors["--green"], 0.5), colors["--action"]];
    // On a dark page the strongest letters are the lightest, and a dark page's colours are light already: there the
    // deep tone is the colour as it is, where ink mixed in would only pale it.
    const deep = lightness(colors["--paper"]) < 0.5 ? 1 : DEEP_SHARE;
    for (const kind of KINDS) sets.push(colors[REVEAL[kind]], mix(ink, colors[REVEAL[kind]], deep));
    same = sets.map((colour) => sets.indexOf(colour));
    inkOf = sets.map(packed);
    paper = packed(colors["--paper"]);
    letGo();
    asked.clear();
    // As large as the largest is drawn, so none is ever enlarged.
    sheet = blank(sets.length, lens ? MOST : 1);
    written = 0;
    const room = 2 + 2 * BLUR * MOST * chh * dpr; // a softer row's, a word that rolls enlarged with it
    spill = [cw, chh].map((cell) => (lens ? Math.ceil((MOST - 1) / 2 + (room + 2) / (cell * dpr)) : Math.ceil(2 / (cell * dpr))));
    const meet = (many: number, size: number, cells: number, cell: number, end: number) =>
      Array.from({ length: many + 1 }, (_, k) => (k === many ? end : Math.round(Math.min(cells, k * size) * cell * dpr)));
    edges = [meet(across, PIECE[0], C, cw, canvas.width), meet(down, PIECE[1], R, chh, canvas.height)];
    whole = true;
  }

  /** Empties the canvases of the letters made so far: left to the browser, an iPhone's memory for them can run out first. */
  function letGo() {
    for (const from of [sheet, ...own]) if (from) from.on.width = 0;
    own = [];
    mixed = undefined;
  }

  /** A sheet with nothing on it yet: `lines` rows of boxes, one for every sign the portrait uses, with `room` round each. */
  function blank(lines: number, size: number, room = lens ? 1 : 0): Sheet {
    // With a lens the middle is on a whole pixel, whatever the size: a letter that goes from one to another keeps its place.
    const box = (x: number) => (lens ? 2 * Math.ceil(x / 2 + room) : Math.ceil(x));
    const [w, h] = [box(cw * dpr * size), box(chh * dpr * size)];
    return { on: Object.assign(document.createElement("canvas"), { width: w * glyphs.length, height: h * lines }), w, h, size };
  }

  /** Writes a sheet's row `k`: every sign in one colour, each in the middle of its box. */
  function write({ on, w, h, size }: Sheet, k: number, colour: string) {
    const fs = chh * dpr * size;
    const a = on.getContext("2d")!;
    a.textAlign = "center";
    a.textBaseline = "middle";
    a.font = weight + " " + fs + "px " + font;
    a.fillStyle = colour;
    glyphs.forEach((ch, j) => a.fillText(ch, j * w + w / 2, k * h + h / 2 + fs * 0.04));
  }

  /** The sheet's row for a colour set, written if it wasn't. */
  function sheetRow(set: number) {
    const k = same[set];
    if (!((written >> k) & 1)) write(sheet, k, sets[k]);
    written |= 1 << k;
    return k;
  }

  const rowKey = (size: number, soft: number, set: number) => (size * (SOFTEST + 1) + soft) * sets.length + same[set];

  /** The row of a size in a colour, `soft` steps out of focus; none if it isn't made yet, and then it is asked for, as its mask is. */
  function rowOf(size: number, soft: number, set: number) {
    const key = rowKey(size, soft, set);
    if (!own[key] || (mixes && !own[key].mask)) asked.add(key);
    return own[key];
  }

  /** Makes rows that were asked for: `most` of them, and none once it has been at it for `long` (ms). */
  function makeRows(most: number, long: number) {
    const from = performance.now();
    for (const key of asked) {
      if (most-- <= 0 || performance.now() - from > long) return;
      asked.delete(key);
      const made = own[key];
      if (made) {
        made.mask = maskOf(made);
        continue;
      }
      const kind = Math.floor(key / sets.length);
      const size = sizes ? sizes.each[Math.floor(kind / (SOFTEST + 1))] : 1;
      const spread = ((kind % (SOFTEST + 1)) / SOFTEST) * BLUR * chh * dpr * size;
      const row = blank(1, size, lens ? 1 + spread : 0);
      write(row, 0, sets[key % sets.length]);
      const on = spread ? blurred(row.on, spread) : row.on;
      own[key] = { ...row, on };
      if (mixes) own[key].mask = maskOf(own[key]);
      if (spread) row.on.width = 0;
    }
  }

  /** How much ink each pixel of a row has, to mix its letters in memory just as they are drawn at rest. */
  function maskOf({ on: row, w, h }: Sheet): Mask {
    const { data, width: wide } = row.getContext("2d")!.getImageData(0, 0, row.width, row.height);
    const on = new Uint8Array(wide * h);
    for (let i = 0; i < on.length; i++) on[i] = data[4 * i + 3];
    return { on, w, h, wide };
  }

  /** A row out of focus: the same ink spread over a disc, by copying it faintly round it. */
  function blurred(row: HTMLCanvasElement, radius: number) {
    const to = Object.assign(document.createElement("canvas"), { width: row.width, height: row.height });
    const a = to.getContext("2d")!;
    a.globalCompositeOperation = "lighter";
    a.globalAlpha = 1 / BLUR_COPIES;
    for (let n = 0; n < BLUR_COPIES; n++) {
      const r = radius * Math.sqrt((n + 0.5) / BLUR_COPIES);
      const t = n * 2.39996; // the golden angle: they fill the disc evenly
      a.drawImage(row, r * Math.cos(t), r * Math.sin(t));
    }
    return to;
  }

  // The weight the page asks for may not have loaded yet (the light, the first time dark mode is on): load it, then
  // draw again, unless the page has asked for another weight meanwhile.
  const loading = new Set<string>();
  function loadFont() {
    const w = weight;
    if (loading.has(w)) return;
    loading.add(w);
    // Loaded already: the sheet just built has it.
    if (document.fonts.check(`${w} 16px ${family}`)) return;
    document.fonts.load(`${w} 16px ${family}`).then(
      () => {
        if (destroyed || w !== weight) return;
        buildAtlas();
        draw(performance.now());
        kick();
      },
      () => {},
    );
  }

  /** Works out the columns on the screen; true if they changed. */
  function view() {
    const r = canvas.getBoundingClientRect();
    const screen = document.documentElement.clientWidth || window.innerWidth;
    // A column more on each side: what slides it may stop between two of the steps the observer below tells of.
    const from = r.width ? Math.max(0, Math.floor(-r.left / cw) - 1) : 0;
    const to = r.width ? Math.min(C - 1, Math.ceil((screen - r.left) / cw)) : C - 1;
    const changed = from !== firstCol || to !== lastCol;
    firstCol = from;
    lastCol = to;
    return changed;
  }

  /** Sizes the canvas to its box and builds the sheet of letters for it; draws it again, unless it is about to be. */
  function resize(paint = true) {
    W = canvas.getBoundingClientRect().width || canvas.width;
    cw = W / C;
    chh = cw / CELL_ASPECT;
    canvas.style.height = chh * R + "px";
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(chh * R * dpr);
    view();
    buildAtlas();
    if (paint) draw(performance.now());
  }

  function findHot() {
    hot = -1;
    if (!pointer) return;
    let best = 1e9;
    for (let i = 0; i < N; i++) {
      if (word[i] < 0 || base[i] < 0.06) continue;
      const dx = col[i] * cw + cw / 2 - pointer.x;
      const dy = row[i] * chh + chh / 2 - pointer.y;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        hot = word[i];
      }
    }
    if (best > chh * 1.5 * (chh * 1.5)) hot = -1;
  }

  /** Draws one sign of a sheet's row `line`, its middle at (x, y), `z` times as large; `top` to `foot` is the part of its height that shows, `down` how far below its place. */
  function stamp(from: Sheet, sign: number, line: number, x: number, y: number, z: number, top = 0, foot = 1, down = 0) {
    const { on, w, h } = from;
    ctx.drawImage(on, sign * w, (line + top) * h, w, (foot - top) * h, x - (w * z) / 2, y + (top + down - 0.5) * h * z, w * z, (foot - top) * h * z);
  }

  /** Which piece a place on the canvas is in, given where they meet; one off it is in the nearest. */
  function pieceAt(meet: number[], x: number) {
    let k = 0;
    while (k + 2 < meet.length && meet[k + 1] <= x) k++;
    return k;
  }

  /** A letter's strength on the screen, `up` as far as it rolls and `lit` as far as it is lit. */
  const shade = (s: number, up: number, lit: number, ink: number) => Math.min(1, Math.min(1, 0.03 + 0.97 * s) * (light + (1 - light) * lit) * (ink + (1 - ink) * up));

  /** How letter `i` is painted, as one number: the same as last time, and it needs no painting. 0 is not at all, and -1 always anew: the pointer or a roll has it, or its row isn't made yet. */
  function likeness(i: number) {
    if (rise[i] || round[i] || lift[i] || (hot >= 0 && word[i] === hot)) return -1;
    if (cur[i] < 0.03 || col[i] < firstCol || col[i] > lastCol) return 0;
    if (!own[rowKey(sizeIx[i], softs[i], setIx[i])]?.mask) return -1;
    let k = 1 + Math.round(LEVELS * shade(cur[i], 0, 0, inks[i]));
    k = k * SIZES + sizeIx[i];
    k = k * (SOFTEST + 1) + softs[i];
    k = k * sets.length + setIx[i];
    return k * glyphs.length + signs[i];
  }

  /** Draws letter `i`, as the sign `sign`: at its strength, its size and its sharpness, in its colour, and rolling if it is. */
  function paint(i: number, sign: number) {
    const up = rise[i];
    const s = cur[i] + Math.max(0, ROLL_STRONG - cur[i]) * up;
    if (s < 0.03 || col[i] < firstCol || col[i] > lastCol) return;
    const isHot = hot >= 0 && !!pointer && word[i] === hot && motionOn();
    const lit = Math.max(lift[i], up);
    const [size, soft, ink] = [sizes ? sizes.each[sizeIx[i]] : 1, softs[i], inks[i]];
    // A word that rolls steps forward: up to its line's own size.
    const big = size + Math.max(0, 1 - size) * up;
    const alpha = shade(s, up, isHot ? 1 : lit, ink);
    // On the screen's own pixels: its cell's when every letter is alike; with a lens, the nearest to its middle.
    const x = lens ? Math.round((col[i] + 0.5) * cw * dpr) : Math.round(col[i] * cw * dpr) + sheet.w / 2;
    const y = lens ? Math.round((row[i] + 0.5) * chh * dpr) : Math.round(row[i] * chh * dpr) + sheet.h / 2;
    // Under the pointer a letter fades from the page's colour into its kind's, as it comes up to full strength; the
    // highlighted word's are in the action colour, with no block behind them.
    const to = up > lift[i] ? tint[i] : revealIx[i];
    const t = isHot || !to || to === setIx[i] ? 0 : smooth(0.05, 0.7, lit);
    const at = round[i];
    const part = at < STEPS ? at - Math.floor(at) : 0;
    // In colour `set`, `share` of its ink, sharp or as soft as it is at rest: from its size's own row, or from the sheet
    // until that is made, and while it rolls, which changes its size at every frame.
    const put = (set: number, share: number, sharp: boolean) => {
      if (share < 0.01) return;
      ctx.globalAlpha = alpha * share;
      const mine = (lens || mixes) && !(up && sharp) ? rowOf(sizeIx[i], sharp ? 0 : soft, set) : undefined;
      const from = mine ?? sheet;
      const [line, z] = [mine ? 0 : sheetRow(set), big / from.size];
      if (!part) return stamp(from, at > 0 && at < STEPS ? reelSign(i, at) : sign, line, x, y, z);
      // On its way round: the sign that goes leaves by the top of its line and the next comes in from below it.
      const tall = Math.min(1, (chh * dpr * from.size) / from.h); // the line's share of the box, which has room round it
      const top = (1 - tall) / 2;
      stamp(from, reelSign(i, Math.floor(at)), line, x, y, z, top + part * tall, top + tall, -part * tall);
      stamp(from, reelSign(i, Math.floor(at) + 1), line, x, y, z, top, top + part * tall, (1 - part) * tall);
    };
    // At rest it is as soft as the lens makes it; the pointer brings it into focus, and so does a roll.
    const focus = isHot ? 1 : t || (soft ? lit : 0);
    put(setIx[i], 1 - focus, false);
    put(isHot ? 6 : t ? to : setIx[i], focus, true);
  }

  /** The sign at a step of a letter's way round: its own at both ends, the same few others each time in between. */
  const reelSign = (i: number, step: number) =>
    step <= 0 || step >= STEPS ? glyph[i] : gIndex[SCRAMBLE[LETTERS + ((i * 7 + step * 5) % (SCRAMBLE.length - LETTERS))]];

  /** Whether what is seen at a place of the window, inside the portrait, is the portrait. */
  function shows(x: number, y: number) {
    const root = canvas.getRootNode() as Document | ShadowRoot;
    const top = root.elementFromPoint(x, y);
    // What the portrait sits behind, in the element it is within, is part of its picture; and so is all it sits in.
    return !!top && (target.contains(top) || top.contains(canvas) || top === (root as ShadowRoot).host);
  }

  /** Whether both ends of a word are on the screen, their tops and their feet, with nothing else of the page over them. */
  function seen(word: readonly number[]) {
    const r = canvas.getBoundingClientRect();
    return [word[0], word[word.length - 1]].every((i) =>
      [0.1, 0.9].every((part) => shows(r.left + ((col[i] + 0.5) / C) * r.width, r.top + ((row[i] + part) / R) * r.height)),
    );
  }

  /** Whether something else of the page covers all of it that is on the screen: nine places are looked at, now and then. */
  function isCovered(now: number) {
    if (now - lookedAt < COVERED) return covered;
    lookedAt = now;
    const r = canvas.getBoundingClientRect();
    const [left, top] = [Math.max(0, r.left), Math.max(0, r.top)];
    const [wide, tall] = [Math.min(window.innerWidth, r.right) - left, Math.min(window.innerHeight, r.bottom) - top];
    const places = [1 / 6, 1 / 2, 5 / 6];
    covered = wide > 0 && tall > 0 && !places.some((p) => places.some((q) => shows(left + p * wide, top + q * tall)));
    return covered;
  }

  /** Moves the rolling words on, starts the next when it is time, and says whether any of it is still to be drawn. */
  function board(now: number) {
    if (!rolls || !motionOn()) return false;
    let ended = false;
    for (const b of boards) {
      let on = false;
      for (const i of b.word) {
        const at = reel(now - b.since, col[i] - col[b.word[0]]);
        round[i] = at.turn;
        // Where the head has turned away from under it, it goes.
        rise[i] = base[i] < 0 ? Math.min(at.rise, 0.8 * rise[i]) : at.rise;
        on ||= at.turn < STEPS || at.rise > 0;
      }
      if (!on) {
        for (const i of b.word) round[i] = rise[i] = tint[i] = 0;
        b.since = -1;
        ended = true;
      }
    }
    if (ended) {
      boards = boards.filter((b) => b.since >= 0);
      calm = false; // the last of it is drawn with all the rest, so what stays is the portrait at rest, pixel for pixel
    }
    const left = rollUntil - now;
    if (now >= rollFrom && now >= nextRoll && left >= rollTime(1) && boards.length < ROLLS) {
      if (!words) {
        words = rolling(list, model);
        whose = takeTurns(words.map((word) => nameOf(word, list)));
      }
      // Those that are on the screen, that the head has not turned away from, nor the pointer lit, and that there is time for.
      const free = [...words.keys()].filter((k) => {
        const word = words![k];
        const [from, to] = [col[word[0]], col[word[word.length - 1]]];
        if (from < firstCol || to > lastCol || left < rollTime(to - from + 1)) return false;
        return word.every((i) => base[i] >= 0 && !lift[i] && !rise[i]);
      });
      if (enough === null) {
        let some = 0;
        enough = free.some((k) => seen(words![k]) && ++some === FEWEST);
      }
      if (!enough) {
        rollUntil = 0;
        return boards.length > 0;
      }
      const next = whose(free, (k) => seen(words![k]));
      if (next !== undefined) {
        const word = words[next];
        const colour = Math.random() < ROLL_COLOUR;
        for (const i of word) tint[i] = colour ? tones(0, set0[i], list[i].kind).reveal : 0;
        boards.push({ word, since: now });
      }
      nextRoll = now + ROLL_EVERY[0] + Math.random() * (ROLL_EVERY[1] - ROLL_EVERY[0]);
    }
    return boards.length > 0 || left >= rollTime(1);
  }

  /** The pieces letter `i` may have ink in, called with each until one answers yes; true if one did. */
  function inPieces(i: number, each: (piece: number) => boolean) {
    const [left, last] = [Math.floor(Math.max(0, col[i] - spill[0]) / PIECE[0]), Math.floor(Math.min(C - 1, col[i] + spill[0]) / PIECE[0])];
    const [top, foot] = [Math.floor(Math.max(0, row[i] - spill[1]) / PIECE[1]), Math.floor(Math.min(R - 1, row[i] + spill[1]) / PIECE[1])];
    for (let r = top; r <= foot; r++) for (let c = left; c <= last; c++) if (each(r * across + c)) return true;
    return false;
  }

  /**
   * Draws the portrait letter by letter; or, where it mixes them and until it is `there`, at rest, only what changed since the
   * last frame, piece by piece: its letters mixed in memory (ink.ts), and on top of them those the pointer or a roll has.
   */
  function drawChanges(there: boolean) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (there || !mixes || !canvas.width || !canvas.height) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors["--paper"];
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < N; i++) paint(i, signs[i]);
      ctx.globalAlpha = 1;
      return;
    }
    pieces.fill(0);
    let changed = 0;
    const mark = (piece: number) => {
      changed += 1 - pieces[piece];
      pieces[piece] = 1;
      return false;
    };
    for (let i = 0; i < N; i++) {
      const like = likeness(i);
      if (like === painted[i] && like >= 0) continue;
      painted[i] = like;
      inPieces(i, mark);
    }
    if (whole || changed > WHOLE * pieces.length) pieces.fill(1);
    mixed ??= { px: new Uint32Array(canvas.width * canvas.height), w: canvas.width, h: canvas.height };
    const to = mixed;
    let [top, foot] = [to.h, 0];
    for (let r = 0; r < down; r++)
      for (let c = 0; c < across; c++) {
        if (!pieces[r * across + c]) continue;
        const from = c;
        while (c + 1 < across && pieces[r * across + c + 1]) c++;
        for (let y = edges[1][r]; y < edges[1][r + 1]; y++) to.px.fill(paper, y * to.w + edges[0][from], y * to.w + edges[0][c + 1]);
        [top, foot] = [Math.min(top, edges[1][r]), Math.max(foot, edges[1][r + 1])];
      }
    // Those beside a piece reach into it, and in the same order as always: where two meet, the later is on top.
    const anew = (piece: number) => !!pieces[piece];
    for (let i = 0; i < N; i++) if (painted[i] > 0 && inPieces(i, anew)) mixLetter(i, to);
    // From the first line that changed to the last, at once: Safari takes as long over a small part as over a large one.
    if (foot > top) ctx.putImageData(new ImageData(new Uint8ClampedArray(to.px.buffer as ArrayBuffer, 4 * top * to.w, 4 * (foot - top) * to.w), to.w), 0, top);
    for (let i = 0; i < N; i++) if (painted[i] < 0) paint(i, signs[i]);
    ctx.globalAlpha = 1;
  }

  /** Mixes letter `i` into the pieces that are drawn anew. */
  function mixLetter(i: number, to: Pixels) {
    const mask = own[rowKey(sizeIx[i], softs[i], setIx[i])]!.mask!;
    const x = lens ? Math.round((col[i] + 0.5) * cw * dpr) - mask.w / 2 : Math.round(col[i] * cw * dpr);
    const y = lens ? Math.round((row[i] + 0.5) * chh * dpr) - mask.h / 2 : Math.round(row[i] * chh * dpr);
    const strength = shade(cur[i], 0, 0, inks[i]);
    const [c0, c1] = [pieceAt(edges[0], x), pieceAt(edges[0], x + mask.w - 1)];
    const [r0, r1] = [pieceAt(edges[1], y), pieceAt(edges[1], y + mask.h - 1)];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        if (!pieces[r * across + c]) continue;
        mixIn(to, mask, signs[i], x, y, inkOf[setIx[i]], strength, { left: edges[0][c], top: edges[1][r], right: edges[0][c + 1], foot: edges[1][r + 1] });
      }
  }

  /** Draws the rolling words alone, each on its own piece of the page's paper: everything else is as it was. */
  function drawBoards() {
    whole = true; // what they were drawn over is drawn again with the rest
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const { word } of boards) {
      const [first, last] = [word[0], word[word.length - 1]];
      const x = Math.round(col[first] * cw * dpr);
      const y = Math.round(row[first] * chh * dpr);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors["--paper"];
      ctx.fillRect(x, y, Math.round((col[last] + 1) * cw * dpr) - x, Math.round((row[first] + 1) * chh * dpr) - y);
      for (const i of word) paint(i, glyph[i]);
    }
    ctx.globalAlpha = 1;
  }

  /** Draws it all; `atOnce`, with every letter and the head where they are going, as when nobody sees it get there. */
  function draw(now: number, atOnce = false) {
    const rolling = board(now);
    const motion = motionOn();
    const introT = now - t0;
    const intro = motion && now < introUntil;
    const pr = motion ? pointer : null;
    const Rr = Math.max(70, W * 0.17);
    const R2 = Rr * Rr;
    if (motion) turn(now, atOnce);
    const a = motion ? ambient(now - t0) : null;
    const glow = a ? a.glow : 0;
    let moving = false;
    // The first frame at SETTLE sets each letter where it was going, a step of a few of the screen's 256 at most on a
    // slow screen, so it is still by then however few frames it drew. Not under the pointer: there, the words ease.
    const end = !!a && !ended && now - t0 >= SETTLE;
    if (end) ended = true;

    if (a && a.glitches && !intro && now > nextGlitch) {
      for (let k = 0; k < a.glitches; k++) {
        const q = (Math.random() * N) | 0;
        if (base[q] >= CUT && over[q] < 0) {
          over[q] = 0;
          overUntil[q] = now + 180 + Math.random() * 320;
        }
      }
      nextGlitch = now + 110;
    }
    const sweep = a && glow > 0 ? a.scan : -9;
    if (lens || mixes) for (let i = 0; i < N; i++) rowOf(sizeIx[i], softs[i], setIx[i]);
    // Covered, it draws four times a second: more of them each time, so it is done with them as soon.
    const share = motion ? (covered ? 5 : 1) : Infinity;
    makeRows(share * ROWS, share * MAKING);

    for (let i = 0; i < N; i++) {
      const b = base[i];
      const x = col[i] * cw;
      const y = row[i] * chh;
      let tgt = rest(b);
      if (glow > 0) {
        const u = (col[i] / C + row[i] / R) / 2;
        const du = (u - sweep) / 0.06;
        const boost = Math.exp(-du * du) * glow;
        if (boost > 0.01) tgt = Math.max(tgt, b + boost * (0.12 + 0.3 * b));
      }
      let near = 0;
      if (pr) {
        const dx = x + cw / 2 - pr.x;
        const dy = y + chh / 2 - pr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          const f = 1 - smooth(0, Rr, Math.sqrt(d2));
          near = f;
          // Reveal: hidden fine letters come back at their true shade and the darks get bolder.
          tgt = Math.max(tgt, Math.min(1, b * (1 + 0.9 * f) + (b > 0.02 ? 0.05 * f : 0)));
        }
        if (word[i] === hot && hot >= 0 && b >= 0) tgt = Math.max(tgt, 0.9);
      }
      if (intro) {
        const di = delay[i];
        if (introT < di) {
          tgt = 0;
          cur[i] = 0;
        } else if (introT < di + 340 && over[i] < 0) {
          over[i] = 0; // its first sign is picked below, and stays its own until the next is due
          overUntil[i] = t0 + di + 340;
        }
      }
      // Each eases toward where it is going, and is there once it is close enough, so the portrait can come to rest.
      const c0 = cur[i];
      let c = motion ? c0 + (tgt - c0) * (late[i] ? CATCH_UP : tgt > c0 ? 0.28 : 0.075) : tgt;
      if (Math.abs(tgt - c) < STILL || (end && near === 0) || atOnce) {
        c = tgt;
        late[i] = 0;
      } else moving = true;
      cur[i] = c;
      const l0 = lift[i];
      let l = motion ? l0 + (near - l0) * (near > l0 ? 0.28 : 0.075) : 0;
      if (Math.abs(near - l) < STILL || atOnce) l = near;
      else moving = true;
      lift[i] = l;

      let gi = glyph[i];
      if (over[i] >= 0) {
        if (now >= overUntil[i]) over[i] = -1;
        else {
          moving = true;
          if (now >= nextFlip[i]) {
            over[i] = gIndex[SCRAMBLE[(Math.random() * SCRAMBLE.length) | 0]];
            nextFlip[i] = now + 55;
          }
          gi = over[i];
        }
      }
      signs[i] = gi;
    }
    // At rest: every letter where it is going, the head where it was asked to face, and what it does by itself over. The
    // frame that comes to rest is drawn whole, so what stays is the portrait itself, however it got there.
    const there =
      !moving && !intro && glow === 0 && !turning() && yaw.at === shownYaw && pitch.at === shownPitch && !(sways() && now - t0 < SETTLE);
    drawChanges(there);
    whole = there; // what is drawn at rest isn't in memory
    lastDraw = now;
    calm = there && !(asked.size && motion);
    if (calm) mixed = undefined; // it is as large as the picture
    if (there && behind < SLOW) mixes = false;
    still = calm && !rolling;
    if (!drawn) {
      drawn = true;
      opts.onFirstDraw?.();
    }
  }

  function loop(now: number) {
    raf = 0;
    const last = before;
    before = 0; // it is late only for a loop that goes on
    if (!visible || document.hidden || !motionOn()) {
      mixed = undefined; // nobody sees it, and it is as large as the picture
      whole = true;
      return;
    }
    if (last && behind < SLOW) {
      behind = now - last > LATE[0] && now - last < LATE[1] ? behind + 1 : 0;
      if (behind === SLOW && !mixes) mixes = whole = reads;
    }
    const rolling = calm && board(now);
    if (calm && rolling) drawBoards();
    else if (calm) still = true; // nothing has changed since the last frame, and nothing will
    else if (isCovered(now)) {
      if (now - lastDraw >= COVERED) draw(now, true);
    }
    else if (pointer || now < introUntil || turning() || now - lastDraw > 32) draw(now); // at about 30 fps unless asked for more
    if (still || destroyed) return; // whoever hears of its first frame may stop it
    before = now;
    raf = requestAnimationFrame(loop);
  }
  /** Something may move: the loop draws until it is still again. One that had stopped eases on from now. */
  const kick = () => {
    still = calm = false;
    if (raf || !visible || !motionOn()) return;
    lastStep = performance.now();
    raf = requestAnimationFrame(loop);
  };

  /** The visitor is at the pointer. Once it has rested a moment, words may roll, for as long as it does anything by itself. */
  const onHere = (e: Event) => {
    if (!rolls || !motionOn()) return;
    // A browser may tell of the pointer when it is the page that moved under it.
    if (e.type === "pointermove") {
      const { clientX: x, clientY: y } = e as PointerEvent;
      if (x === last.x && y === last.y) return;
      last = { x, y };
    }
    rollFrom = performance.now() + PAUSE;
    rollUntil = rollFrom + SETTLE;
    enough = null;
    still = false;
    if (!raf && visible) raf = requestAnimationFrame(loop);
  };

  function onMove(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    findHot();
    kick();
  }
  function onLeave() {
    pointer = null;
    hot = -1;
    kick();
  }
  // The head faces the pointer anywhere on the page (aim, in turn.ts); the next frame works out where that is
  // from the head. A finger scrolls the page instead.
  function onAim(e: PointerEvent) {
    if (e.pointerType === "touch" || !motionOn()) return;
    aimAt = { x: e.clientX, y: e.clientY };
    kick();
  }
  // Off the page, or away to another window: back to facing front.
  function onAway(e?: MouseEvent) {
    if (e?.relatedTarget) return;
    aimAt = null;
    aimYaw = 0;
    aimPitch = 0;
    kick();
  }
  const onBlur = () => onAway();
  function replay() {
    const now = performance.now();
    const m = motionOn();
    t0 = now;
    lastStep = now;
    ended = false;
    introUntil = m ? now + INTRO : 0;
    mixes = m && reads;
    whole = true;
    rollFrom = introUntil;
    rollUntil = now + SETTLE;
    nextRoll = 0;
    enough = null;
    boards = [];
    for (const list of [round, rise, tint]) list.fill(0);
    if (!m) faceFront();
    for (let i = 0; i < N; i++) {
      cur[i] = m ? 0 : rest(base[i]);
      over[i] = -1;
    }
    // With motion, the first frame is the next: what it took to get here was enough for one step.
    if (!m) draw(now);
    kick();
  }

  function listen() {
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerdown", onMove);
    target.addEventListener("pointerleave", onLeave);
    target.addEventListener("pointercancel", onLeave);
    if (rolls) for (const what of HERE) window.addEventListener(what, onHere, { passive: true, capture: true });
    if (!turns) return;
    window.addEventListener("pointermove", onAim, { passive: true });
    document.addEventListener("mouseout", onAway);
    window.addEventListener("blur", onBlur);
  }
  function unlisten() {
    target.removeEventListener("pointermove", onMove);
    target.removeEventListener("pointerdown", onMove);
    target.removeEventListener("pointerleave", onLeave);
    target.removeEventListener("pointercancel", onLeave);
    for (const what of HERE) window.removeEventListener(what, onHere, { capture: true });
    window.removeEventListener("pointermove", onAim);
    document.removeEventListener("mouseout", onAway);
    window.removeEventListener("blur", onBlur);
  }
  listen();
  // The observer reports the size it starts with too: that one changes nothing, and building the sheet again for it
  // would only hold a slow phone up.
  const ro = new ResizeObserver(() => {
    if ((canvas.getBoundingClientRect().width || canvas.width) === W && Math.min(2, window.devicePixelRatio || 1) === dpr) return;
    resize();
  });
  // The window can change without the canvas changing size: then only which columns it shows may change.
  const onView = () => {
    if (!view()) return;
    draw(performance.now());
    kick();
  };
  window.addEventListener("resize", onView);
  // Whatever scrolls it sideways, the page or a box it is in, brings columns onto the screen that weren't drawn.
  document.addEventListener("scroll", onView, { passive: true, capture: true });
  // What moves it with no scroll at all, as a carousel's transform does, is told in steps finer than a column.
  const io = new IntersectionObserver(
    (es) => {
      const shown = es[es.length - 1].isIntersecting;
      if (shown !== visible) {
        visible = shown;
        kick();
      }
      onView();
    },
    { threshold: Array.from({ length: 2 * C + 1 }, (_, i) => i / (2 * C)) },
  );
  document.addEventListener("visibilitychange", kick);
  mq.addEventListener("change", motionOn);
  // Light or dark can change while the page is open: the letters are drawn again in the
  // new mode's colours, as the rest of the page restyles itself.
  const restyle = () => {
    resize();
    loadFont();
    kick();
  };
  const offTheme = (opts.watchTheme ?? watchPageTheme)(restyle);
  // So can a high-contrast theme, and which one: the browser's own doing, whatever tells the page's light from its dark.
  const contrast = [window.matchMedia("(forced-colors: active)"), window.matchMedia("(prefers-color-scheme: dark)")];
  for (const m of contrast) m.addEventListener("change", restyle);

  W = canvas.getBoundingClientRect().width || canvas.width;
  cw = W / C;
  chh = cw / CELL_ASPECT;
  lookFront();
  // The opening draws first; a frame of the portrait at rest before it would only be cleared.
  resize(false);
  replay();
  ro.observe(canvas);
  io.observe(canvas);

  // Redraw once the font has loaded: the first frame may use the fallback.
  loadFont();

  return {
    set(change) {
      if (destroyed) return;
      const next = {
        light: "light" in change ? lightOf(change.light) : light,
        turns: "turn" in change ? change.turn !== false : turns,
        rolls: "roll" in change ? change.roll === true : rolls,
        target: "pointerTarget" in change ? (change.pointerTarget ?? canvas) : target,
      };
      if (next.target !== target || next.turns !== turns || next.rolls !== rolls) {
        unlisten();
        // What the pointer was doing there is over: the words round it go back, and a head told to turn no more.
        if (next.target !== target) onLeave();
        if (!next.turns) onAway();
        if (!next.rolls) {
          boards = [];
          for (const list of [round, rise, tint]) list.fill(0);
          kick();
        }
        ({ turns, rolls, target } = next);
        listen();
      }
      if (next.light === light) return;
      light = next.light;
      draw(performance.now());
      kick();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      letGo();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", kick);
      mq.removeEventListener("change", motionOn);
      offTheme();
      for (const m of contrast) m.removeEventListener("change", restyle);
      unlisten();
      window.removeEventListener("resize", onView);
      document.removeEventListener("scroll", onView, { capture: true });
    },
  };
}
