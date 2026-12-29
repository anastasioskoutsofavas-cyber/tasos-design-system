/*
 * The engine: draws a portrait in words on a canvas. Every letter is drawn at one weight: its strength, from the
 * grid, is its shade alone. At rest it keeps to the page's one colour. Motion: an intro decode, quiet glitches, a
 * diagonal scan, and a reveal under the pointer: the words around it come up to full strength in a colour for each
 * kind of word, and the word it is on turns the action colour. The head turns toward the pointer, anywhere on the page,
 * under letters that keep their places (model.ts, turn.ts); on touch screens it sways slowly by itself. What it does by itself is
 * over within 5 seconds (SETTLE): then it is still, and draws nothing until the pointer asks it to. Under
 * prefers-reduced-motion: one still frame, facing front.
 * Its style is read from CSS custom properties on the canvas: the weight (--portrait-weight), the colours at rest
 * (--ink --ink-3 --blue --green --action --paper) and under the pointer (REVEAL). Canvas 2D, a pre-drawn glyph atlas,
 * DPR capped at 2, and it draws only while on screen and the tab is visible. No dependencies.
 */
import { DEFAULT_COLOURS, resolveColour, REVEAL } from "./colour.js";
import { buildStream, CUT, KINDS, letterList, parseGrid, tones, type Stream } from "./layout.js";
import { CELL_ASPECT, turnModel, type TurnModel } from "./model.js";
import { aim, follow, pose, reachSteps, TILT, TURN, type Moving } from "./turn.js";
import type { Grid, Letter, Shape, Words } from "./types.js";

/** The font the letters are drawn in, unless the options name another. */
export const DEFAULT_FONT = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
/** The weight, unless the page sets --portrait-weight or the options name one. */
const DEFAULT_WEIGHT = "400";
const WEIGHT_VAR = "--portrait-weight";
const SCRAMBLE = "01#*+=-:/<>{}[]%$&ABCDEFGHKMNOPRSTUVXZ";
const DEEP_SHARE = 0.6; // the deep tone on a light page: this share of the colour, the rest ink
const SWAY = [11000, 17000]; // on touch screens, the turn's and the tilt's periods (ms), and their reach below
const SWAY_REACH = [0.53, 0.3];
const NEAR = 0.0004; // the head this close to where it was asked to face (radians) is there
// The sway starts by itself, so it is over within 5 seconds (WCAG 2.2.2): as it was
// for its first half, then easing back to facing front by SETTLE (ms), and still from then on.
export const SETTLE = 5000;
// So are the glitches and the scan: as they were for the first half of SETTLE, then
// fading, and gone a second before it, so the last glitch (half a second at most) and the letters the scan lit are
// back at rest by SETTLE (ambient).
const SCAN = 7000; // the scan's pace, as it always had: 1.7 diagonals in this long (ms)
const GLITCHES = 4; // the letters that glitch at each tick, every 110 ms
const STILL = 0.02; // a letter this close to the strength it is going to is there: a few of the screen's 256 steps

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * What the portrait does by itself, t ms after it starts: the letters that glitch at each tick, how strong the scan's
 * light is (0 to 1), and where the scan is on the diagonal, 0 the top left and 1 the bottom right; its light reaches
 * 0.13 either side. One pass, from just off the first letter.
 */
export function ambient(t: number) {
  const glow = 1 - smooth(SETTLE / 2, SETTLE - 1000, t);
  return { glitches: Math.round(GLITCHES * glow), glow, scan: (t / SCAN) * 1.7 - 0.13 };
}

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
  /** The letters, worked out already (preparePortrait); without them they are worked out here, all at once. */
  prepared?: Prepared;
  /** How the portrait hears that the page turned light or dark. Default: watchPageTheme. */
  watchTheme?: (redraw: () => void) => () => void;
};

/** What the portrait works out before it can draw: the grid, the word stream, the head's shape and the letters. */
export type Prepared = { grid: Grid; stream: Stream; model: TurnModel; letters: Letter[] };

/** What can change on a portrait that is drawn, without starting it again: what isn't named stays as it is. */
export type PortraitChange = Pick<PortraitOptions, "light" | "turn" | "pointerTarget">;

export type Portrait = { destroy: () => void; set: (change: PortraitChange) => void };

/** How strong at rest: 0 to 1, and full strength for anything that isn't a number. */
const lightOf = (light: number | undefined) => (typeof light === "number" && Number.isFinite(light) ? Math.min(1, Math.max(0, light)) : 1);

/**
 * Works the portrait's letters out a step at a time, pausing after each: the head's shape, each of the five poses that
 * find where a turn can draw, then the letters. On a slow phone that is several short tasks the page can paint between,
 * not one long one that holds it up. Null once `stop` says it is no longer wanted.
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
  const model = turnModel(g, shape);
  const steps = reachSteps(model);
  let r = steps.next();
  while (!r.done) {
    await pause();
    if (stop()) return null;
    r = steps.next();
  }
  return { grid: g, stream, model, letters: letterList(g, stream, model, r.value) };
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

  let atlas: HTMLCanvasElement;
  let aw = 0;
  let ah = 0;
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

  const motionOn = () => !mq.matches;
  const rest = (b: number) => (b >= CUT ? b : 0);
  const turning = () => aimYaw !== yaw.at || aimPitch !== pitch.at || yaw.speed !== 0 || pitch.speed !== 0;
  const face = (y: number, p: number) => {
    yaw.at = y;
    pitch.at = p;
    yaw.speed = pitch.speed = 0;
  };

  /** Moves the head toward where it's asked to face and, once it has moved, sets each letter's strength from the pose. */
  function turn(now: number) {
    // Its turn off, it is at the front, or on its way back there.
    if (!turns && !turning() && yaw.at === shownYaw && pitch.at === shownPitch) return;
    const dt = Math.min(0.1, Math.max(0, now - lastStep) / 1000);
    lastStep = now;
    if (sways()) {
      // No pointer to follow: a slow sway, from facing front, as a person sitting for a portrait shifts; then still.
      const t = now - t0;
      const left = 1 - smooth(SETTLE / 2, SETTLE, t);
      aimYaw = Math.sin((t / SWAY[0]) * 2 * Math.PI) * SWAY_REACH[0] * TURN * left;
      aimPitch = Math.sin((t / SWAY[1]) * 2 * Math.PI) * SWAY_REACH[1] * TILT * left;
      face(aimYaw, aimPitch);
    } else {
      if (aimAt) {
        // Once a frame at most, and only while the portrait is drawn: where the head is on the screen now.
        const r = canvas.getBoundingClientRect();
        const head = { x: r.left + ((model.cx + 0.5) / C) * r.width, y: r.top + ((model.cy + 0.5) / R) * r.height };
        ({ yaw: aimYaw, pitch: aimPitch } = aim(aimAt.x, aimAt.y, head, { width: window.innerWidth, height: window.innerHeight }));
        aimAt = null;
      }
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
    pose(model, shownYaw, shownPitch, turned);
    for (let i = 0; i < N; i++) {
      const b = turned[cell[i]];
      if (b === base[i]) continue;
      // The letter keeps whatever lifts it now (the scan, the pointer) and takes the new strength under it at once.
      cur[i] = Math.max(0, cur[i] + rest(b) - rest(base[i]));
      base[i] = b;
      tone(i, b);
    }
  }

  /** Facing front: every letter back at the grid's own strength. */
  function faceFront() {
    face(0, 0);
    aimYaw = aimPitch = shownYaw = shownPitch = 0;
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
    const sets = [ink, colors["--ink-3"], colors["--blue"], mix(ink, colors["--blue"], 0.5), colors["--green"], mix(ink, colors["--green"], 0.5), colors["--action"]];
    // On a dark page the strongest letters are the lightest, and a dark page's colours are light already: there the
    // deep tone is the colour as it is, where ink mixed in would only pale it.
    const deep = lightness(colors["--paper"]) < 0.5 ? 1 : DEEP_SHARE;
    for (const kind of KINDS) sets.push(colors[REVEAL[kind]], mix(ink, colors[REVEAL[kind]], deep));
    const fs = chh * dpr;
    const gw = Math.ceil(cw * dpr);
    const gh = Math.ceil(chh * dpr);
    atlas = document.createElement("canvas");
    aw = gw;
    ah = gh;
    atlas.width = gw * glyphs.length;
    atlas.height = gh * sets.length;
    const a = atlas.getContext("2d")!;
    a.textAlign = "center";
    a.textBaseline = "middle";
    a.font = weight + " " + fs + "px " + font;
    sets.forEach((colour, si) => {
      a.fillStyle = colour;
      glyphs.forEach((ch, j) => a.fillText(ch, j * gw + gw / 2, si * gh + gh / 2 + fs * 0.04));
    });
  }

  // The weight the page asks for may not have loaded yet (the light, the first time dark mode is on): load it, then
  // draw again, unless the page has asked for another weight meanwhile.
  const asked = new Set<string>();
  function loadFont() {
    const w = weight;
    if (asked.has(w)) return;
    asked.add(w);
    // Loaded already: the sheet just built has it.
    if (document.fonts.check(`${w} 16px ${family}`)) return;
    document.fonts.load(`${w} 16px ${family}`).then(
      () => {
        if (destroyed || w !== weight) return;
        buildAtlas();
        draw(performance.now());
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

  function draw(now: number) {
    const motion = motionOn();
    const introT = now - t0;
    const intro = motion && now < introUntil;
    const pr = motion ? pointer : null;
    const Rr = Math.max(70, W * 0.17);
    const R2 = Rr * Rr;
    if (motion) turn(now);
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

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colors["--paper"];
    ctx.fillRect(0, 0, canvas.width, canvas.height);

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
      let c = motion ? c0 + (tgt - c0) * (tgt > c0 ? 0.28 : 0.075) : tgt;
      if (Math.abs(tgt - c) < STILL || (end && near === 0)) c = tgt;
      else moving = true;
      cur[i] = c;
      const l0 = lift[i];
      let l = motion ? l0 + (near - l0) * (near > l0 ? 0.28 : 0.075) : 0;
      if (Math.abs(near - l) < STILL) l = near;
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
      const s = cur[i];
      if (s < 0.03 || col[i] < firstCol || col[i] > lastCol) continue;
      const isHot = !!pr && word[i] === hot && hot >= 0;
      const alpha = Math.min(1, 0.03 + 0.97 * s) * (isHot ? 1 : light + (1 - light) * lift[i]);
      const dx = Math.round(x * dpr);
      const dy = Math.round(y * dpr);
      if (isHot) {
        // The highlighted word: its letters in the action colour, no block.
        ctx.globalAlpha = alpha;
        ctx.drawImage(atlas, gi * aw, 6 * ah, aw, ah, dx, dy, aw, ah);
        continue;
      }
      // Under the pointer a letter fades from the page's colour into its kind's, as it comes up to full strength.
      const t = revealIx[i] === setIx[i] ? 0 : smooth(0.05, 0.7, lift[i]);
      if (t < 0.99) {
        ctx.globalAlpha = alpha * (1 - t);
        ctx.drawImage(atlas, gi * aw, setIx[i] * ah, aw, ah, dx, dy, aw, ah);
      }
      if (t > 0.01) {
        ctx.globalAlpha = alpha * t;
        ctx.drawImage(atlas, gi * aw, revealIx[i] * ah, aw, ah, dx, dy, aw, ah);
      }
    }
    ctx.globalAlpha = 1;
    lastDraw = now;
    // At rest: every letter where it is going, the head where it was asked to face, and what it does by itself over.
    still =
      !moving && !intro && glow === 0 && !turning() && yaw.at === shownYaw && pitch.at === shownPitch && !(sways() && now - t0 < SETTLE);
    if (!drawn) {
      drawn = true;
      opts.onFirstDraw?.();
    }
  }

  function loop(now: number) {
    raf = 0;
    if (!visible || document.hidden || !motionOn()) return;
    if (pointer || now < introUntil || turning() || now - lastDraw > 32) draw(now); // at about 30 fps unless asked for more
    if (!still) raf = requestAnimationFrame(loop);
  }
  /** Something may move: the loop draws until it is still again. One that had stopped eases on from now. */
  const kick = () => {
    still = false;
    if (raf || !visible || !motionOn()) return;
    lastStep = performance.now();
    raf = requestAnimationFrame(loop);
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
    introUntil = m ? now + 1400 : 0;
    if (!m) faceFront();
    for (let i = 0; i < N; i++) {
      cur[i] = m ? 0 : rest(base[i]);
      over[i] = -1;
    }
    draw(now);
    kick();
  }

  function listen() {
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerdown", onMove);
    target.addEventListener("pointerleave", onLeave);
    target.addEventListener("pointercancel", onLeave);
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
  mq.addEventListener("change", replay);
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
  // The opening draws first; a frame of the portrait at rest before it would only be cleared.
  resize(false);
  replay();
  ro.observe(canvas);
  io.observe(canvas);

  // Redraw once the font has loaded: the first frame may use the fallback.
  loadFont();

  return {
    set(change) {
      const next = {
        light: "light" in change ? lightOf(change.light) : light,
        turns: "turn" in change ? change.turn !== false : turns,
        target: "pointerTarget" in change ? (change.pointerTarget ?? canvas) : target,
      };
      if (next.target !== target || next.turns !== turns) {
        unlisten();
        // What the pointer was doing there is over: the words round it go back, and a head told to turn no more.
        if (next.target !== target) onLeave();
        if (!next.turns) onAway();
        ({ turns, target } = next);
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
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", kick);
      mq.removeEventListener("change", replay);
      offTheme();
      for (const m of contrast) m.removeEventListener("change", restyle);
      unlisten();
      window.removeEventListener("resize", onView);
      document.removeEventListener("scroll", onView, { capture: true });
    },
  };
}
