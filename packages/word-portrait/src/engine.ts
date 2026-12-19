/*
 * The engine: draws a portrait in words on a canvas. Every letter is drawn at one weight: its strength, from the
 * grid, is its shade alone. At rest it keeps to the page's one colour. Motion: an intro decode, quiet glitches, a
 * diagonal scan, and a reveal under the pointer: the words around it come up to full strength in a colour for each
 * kind of word, and the word it is on turns the action colour. Under prefers-reduced-motion: one still frame.
 * Its style is read from CSS custom properties on the canvas: the weight (--portrait-weight), the colours at rest
 * (--ink --ink-3 --blue --green --action --paper) and under the pointer (REVEAL). Canvas 2D, a pre-drawn glyph atlas,
 * DPR capped at 2, and it draws only while on screen and the tab is visible. No dependencies.
 */
import { DEFAULT_COLOURS, resolveColour, REVEAL } from "./colour.js";
import { buildStream, CUT, KINDS, layout } from "./layout.js";
import type { Words } from "./types.js";

/** The font the letters are drawn in, unless the options name another. */
export const DEFAULT_FONT = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
/** The weight, unless the page sets --portrait-weight or the options name one. */
const DEFAULT_WEIGHT = "400";
const WEIGHT_VAR = "--portrait-weight";
const SCRAMBLE = "01#*+=-:/<>{}[]%$&ABCDEFGHKMNOPRSTUVXZ";
const CELL_ASPECT = 0.62; // glyph width / line height
const DEEP_SHARE = 0.6; // the deep tone on a light page: this share of the colour, the rest ink

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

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
  /** How the portrait hears that the page turned light or dark. Default: watchPageTheme. */
  watchTheme?: (redraw: () => void) => () => void;
};

export type Portrait = { destroy: () => void };

export function createWordPortrait(canvas: HTMLCanvasElement, opts: PortraitOptions): Portrait {
  const light = typeof opts.light === "number" && Number.isFinite(opts.light) ? Math.min(1, Math.max(0, opts.light)) : 1;
  const target = opts.pointerTarget ?? canvas;
  const font = opts.font ?? DEFAULT_FONT;
  const family = font.split(",")[0].trim();
  const ctx = canvas.getContext("2d")!;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  const list = layout(opts.grid, opts.words);
  const lines = opts.grid.trim().split("\n");
  const R = lines.length;
  const C = lines[0].length;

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
  const glyphs = [...new Set([...buildStream(opts.words).text.replace(/ /g, ""), ...SCRAMBLE])];
  const gIndex: Record<string, number> = {};
  glyphs.forEach((ch, j) => (gIndex[ch] = j));
  list.forEach((q, i) => {
    base[i] = q.b;
    glyph[i] = gIndex[q.ch];
    col[i] = q.c;
    row[i] = q.r;
    word[i] = q.w;
    setIx[i] = q.colour;
    revealIx[i] = q.reveal;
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
  let pointer: { x: number; y: number } | null = null;
  let hot = -1;
  let visible = true;
  let raf = 0;
  let t0 = 0;
  let lastDraw = 0;
  let introUntil = 0;
  let nextGlitch = 0;
  let drawn = false;

  const motionOn = () => !mq.matches;
  const rest = (b: number) => (b >= CUT ? b : 0);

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
    document.fonts.load(`${w} 16px ${family}`).then(
      () => {
        if (destroyed || w !== weight) return;
        buildAtlas();
        draw(performance.now());
      },
      () => {},
    );
  }

  function resize() {
    W = canvas.getBoundingClientRect().width || canvas.width;
    cw = W / C;
    chh = cw / CELL_ASPECT;
    canvas.style.height = chh * R + "px";
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(chh * R * dpr);
    buildAtlas();
    draw(performance.now());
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

    if (motion && !intro && now > nextGlitch) {
      for (let k = 0; k < 4; k++) {
        const q = (Math.random() * N) | 0;
        if (base[q] >= CUT) {
          over[q] = 0;
          overUntil[q] = now + 180 + Math.random() * 320;
        }
      }
      nextGlitch = now + 110;
    }
    const sweep = motion ? ((now % 7000) / 7000) * 1.7 - 0.35 : -9;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colors["--paper"];
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < N; i++) {
      const b = base[i];
      const x = col[i] * cw;
      const y = row[i] * chh;
      let tgt = rest(b);
      if (motion) {
        const u = (col[i] / C + row[i] / R) / 2;
        const du = (u - sweep) / 0.06;
        const boost = Math.exp(-du * du);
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
        if (word[i] === hot && hot >= 0) tgt = Math.max(tgt, 0.9);
      }
      if (intro) {
        const di = delay[i];
        if (introT < di) {
          tgt = 0;
          cur[i] = 0;
        } else if (introT < di + 340) {
          over[i] = 0;
          overUntil[i] = t0 + di + 340;
        }
      }
      const c0 = cur[i];
      cur[i] = motion ? c0 + (tgt - c0) * (tgt > c0 ? 0.28 : 0.075) : tgt;
      lift[i] = motion ? lift[i] + (near - lift[i]) * (near > lift[i] ? 0.28 : 0.075) : 0;

      let gi = glyph[i];
      if (over[i] >= 0) {
        if (now >= overUntil[i]) over[i] = -1;
        else {
          if (now >= nextFlip[i]) {
            over[i] = gIndex[SCRAMBLE[(Math.random() * SCRAMBLE.length) | 0]];
            nextFlip[i] = now + 55;
          }
          gi = over[i];
        }
      }
      const s = cur[i];
      if (s < 0.03) continue;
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
    if (!drawn) {
      drawn = true;
      opts.onFirstDraw?.();
    }
  }

  function loop(now: number) {
    raf = 0;
    if (!visible || document.hidden || !motionOn()) return;
    if (pointer || now < introUntil || now - lastDraw > 32) draw(now); // idle ambient at about 30 fps
    raf = requestAnimationFrame(loop);
  }
  const kick = () => {
    if (!raf && visible && motionOn()) raf = requestAnimationFrame(loop);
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
  }
  function replay() {
    const now = performance.now();
    const m = motionOn();
    t0 = now;
    introUntil = m ? now + 1400 : 0;
    for (let i = 0; i < N; i++) {
      cur[i] = m ? 0 : rest(base[i]);
      over[i] = -1;
    }
    draw(now);
    kick();
  }

  target.addEventListener("pointermove", onMove);
  target.addEventListener("pointerdown", onMove);
  target.addEventListener("pointerleave", onLeave);
  target.addEventListener("pointercancel", onLeave);
  const ro = new ResizeObserver(() => resize());
  const io = new IntersectionObserver((es) => {
    visible = es[0].isIntersecting;
    kick();
  });
  document.addEventListener("visibilitychange", kick);
  mq.addEventListener("change", replay);
  // Light or dark can change while the page is open: the letters are drawn again in the new mode's colours, as the
  // rest of the page restyles itself.
  const restyle = () => {
    resize();
    loadFont();
    kick();
  };
  const offTheme = (opts.watchTheme ?? watchPageTheme)(restyle);

  W = canvas.getBoundingClientRect().width || canvas.width;
  cw = W / C;
  chh = cw / CELL_ASPECT;
  resize();
  replay();
  ro.observe(canvas);
  io.observe(canvas);

  // Redraw once the font has loaded: the first frame may use a fallback.
  loadFont();

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", kick);
      mq.removeEventListener("change", replay);
      offTheme();
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerdown", onMove);
      target.removeEventListener("pointerleave", onLeave);
      target.removeEventListener("pointercancel", onLeave);
    },
  };
}
