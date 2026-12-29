// The bust, started as the components start it. ?shape gives its head its shape, and ?lens its depth of field; ?roll
// lets words on its body roll; ?turn=off keeps its head still; ?stop
// stops it before it can draw; ?twice starts it twice on the one canvas; ?bad gives it no words; ?within names what
// listens for the pointer; ?aside sets it half off the screen's right side; ?pair draws a second beside it.
import { mountPortrait } from "../../../src/index.js";
import { bustGrid, bustShape, bustWords } from "../../fixtures/bust.js";

const query = new URLSearchParams(location.search);
const canvas = document.querySelector("canvas")!;
let fills = 0;
const fill = CanvasRenderingContext2D.prototype.fillRect;
CanvasRenderingContext2D.prototype.fillRect = function (...a) {
  if (this.canvas === canvas) fills++;
  return fill.apply(this, a);
};
// How often each letter of the canvas's sheet has been drawn, the first letter of its words first.
let letters: Record<number, number> = {};
const image = CanvasRenderingContext2D.prototype.drawImage as (...a: unknown[]) => void;
CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
  if (this.canvas === canvas) letters[(a[1] as number) / (a[3] as number)] = (letters[(a[1] as number) / (a[3] as number)] ?? 0) + 1;
  image.apply(this, a);
} as typeof CanvasRenderingContext2D.prototype.drawImage;
const drawnLetters = () => {
  const was = letters;
  letters = {};
  return was;
};
if (query.has("aside")) document.body.style.cssText = "width:2000px;padding-left:600px";
const options = {
  grid: bustGrid,
  words: query.has("bad") ? [] : bustWords,
  shape: query.has("lens") ? { ...bustShape, from: 170, lens: 1.8 } : query.has("shape") ? bustShape : undefined,
  roll: query.has("roll"),
  within: query.get("within") ?? undefined,
  font: "monospace",
  turn: query.get("turn") !== "off",
  onFirstDraw: () => (document.body.dataset.drawn = "1"),
};
if (query.has("twice")) mountPortrait(canvas, options);
const stop = mountPortrait(canvas, options);
if (query.has("stop")) stop();
if (query.has("pair")) {
  document.body.style.cssText = "display:flex;gap:200px";
  const second = document.createElement("canvas");
  document.body.append(second);
  mountPortrait(second, { ...options, onFirstDraw: () => (document.body.dataset.second = "") });
}
document.body.dataset.ready = "";
Object.assign(window, { drawnLetters, stop, change: stop.set, fills: () => fills, pixels: () => canvas.toDataURL() });
