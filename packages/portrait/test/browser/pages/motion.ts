// The bust, started as the components start it. ?shape gives its head its shape, and ?lens its depth of field; ?roll
// lets words roll; ?turn=off keeps its head still; ?stop
// stops it before it can draw; ?twice starts it twice on the one canvas; ?bad gives it no words; ?within names what
// listens for the pointer; ?aside sets it half off the screen's right side; ?pair draws a second beside it.
import { mountPortrait } from "../../../src/index.js";
import { bustGrid, bustShape, bustWords } from "../../fixtures/bust.js";

const query = new URLSearchParams(location.search);
const canvas = document.querySelector("canvas")!;
// How often it has drawn, and how much of the picture: whole at rest, and in the pieces that changed while it moves.
let fills = 0;
let area = 0;
const drew = (on: HTMLCanvasElement, wide: number, high: number) => {
  if (on !== canvas) return;
  fills++;
  area += (wide * high) / (canvas.width * canvas.height);
};
const fill = CanvasRenderingContext2D.prototype.fillRect;
CanvasRenderingContext2D.prototype.fillRect = function (...a) {
  drew(this.canvas, a[2], a[3]);
  return fill.apply(this, a);
};
const put = CanvasRenderingContext2D.prototype.putImageData as (...a: unknown[]) => void;
CanvasRenderingContext2D.prototype.putImageData = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
  const { width, height } = a[0] as ImageData;
  drew(this.canvas, width, height);
  put.apply(this, a);
} as typeof CanvasRenderingContext2D.prototype.putImageData;
const drawnArea = () => {
  const was = area;
  area = 0;
  return was;
};
// The picture before the last frame that drew anything, and how much of it that frame drew.
let before: Uint8ClampedArray | undefined;
let last = 0;
const keepLast = () => {
  const own = canvas.getContext("2d", { willReadFrequently: true })!;
  const read = () => own.getImageData(0, 0, canvas.width, canvas.height).data;
  const ask = window.requestAnimationFrame;
  window.requestAnimationFrame = (f) =>
    ask((t) => {
      const kept = read();
      drawnArea();
      f(t);
      const much = drawnArea();
      if (much) [before, last] = [kept, much];
    });
};
const lastChange = () => {
  const now = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
  let most = 0;
  for (let i = 0; i < now.length; i++) most = Math.max(most, Math.abs(now[i] - before![i]));
  return { most, last };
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
  onFirstDraw: () => {
    document.body.dataset.drawn = "1";
    if (query.has("stops")) stop();
  },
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
Object.assign(window, { keepLast, lastChange, drawnArea, stop, change: stop.set, fills: () => fills, pixels: () => canvas.toDataURL() });
