// The bust, started as the components start it. ?turn=off keeps its head still; ?stop stops it before it can draw;
// ?twice starts it twice on the one canvas; ?bad gives it no words; ?within names what listens for the pointer; ?aside
// sets it half off the screen's right side; ?pair draws a second beside it.
import { mountPortrait } from "../../../src/index.js";
import { bustGrid, bustWords } from "../../fixtures/bust.js";

const query = new URLSearchParams(location.search);
const canvas = document.querySelector("canvas")!;
let fills = 0;
const fill = CanvasRenderingContext2D.prototype.fillRect;
CanvasRenderingContext2D.prototype.fillRect = function (...a) {
  if (this.canvas === canvas) fills++;
  return fill.apply(this, a);
};
if (query.has("aside")) document.body.style.cssText = "width:2000px;padding-left:600px";
const options = {
  grid: bustGrid,
  words: query.has("bad") ? [] : bustWords,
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
Object.assign(window, { stop, change: stop.set, fills: () => fills, pixels: () => canvas.toDataURL() });
