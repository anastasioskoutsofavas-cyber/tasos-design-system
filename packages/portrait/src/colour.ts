/*
 * The page's colours, read as the browser reads them: any CSS colour comes back as #rrggbb, which the engine can mix.
 */
import type { WordKind } from "./types.js";

/** The colour each kind of word takes under the pointer: a custom property on the canvas. */
export const REVEAL: Readonly<Record<WordKind, string>> = {
  statement: "--reveal-statement",
  name: "--reveal-name",
  role: "--reveal-role",
  skill: "--reveal-skill",
  client: "--reveal-client",
};

/** Where the page sets none, the portrait takes these: the light mode of the system's tokens. */
export const DEFAULT_COLOURS: Readonly<Record<string, string>> = {
  "--ink": "#000000",
  "--ink-3": "#666666",
  "--blue": "#000000",
  "--green": "#8a8a8a",
  "--action": "#1d7374",
  "--paper": "#ffffff",
  "--reveal-statement": "#8700ff",
  "--reveal-name": "#e20378",
  "--reveal-role": "#8b7205",
  "--reveal-skill": "#2529d8",
  "--reveal-client": "#3d8331",
};

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

let probe: CanvasRenderingContext2D | null = null;

/**
 * A CSS colour as #rrggbb. Empty or invalid input gives the fallback; a translucent colour counts as opaque, and a
 * fully transparent one as unset. Hex, rgb(), hsl() and names come back from the canvas's own reading of them; any
 * other colour space is painted on one pixel and read back as sRGB.
 */
export function resolveColour(value: string, fallback: string): string {
  const v = value.trim();
  if (!v || !CSS.supports("color", v)) return fallback;
  // A canvas remembers what a name meant, and CanvasText means another colour once the visitor's theme changes.
  if (/^[a-z]+$/i.test(v)) probe = null;
  probe ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!probe) return fallback;
  probe.fillStyle = v;
  const read = String(probe.fillStyle);
  if (/^#[0-9a-f]{6}$/i.test(read)) return read.toLowerCase();
  const rgba = read.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);
  if (rgba) return Number(rgba[4] ?? 1) === 0 ? fallback : hex(+rgba[1], +rgba[2], +rgba[3]);
  probe.clearRect(0, 0, 1, 1);
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return a === 0 ? fallback : hex(r, g, b);
}
