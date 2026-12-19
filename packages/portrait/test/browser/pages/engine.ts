// The engine called directly: the page every wrapper's pixels are held to.
import { createWordPortrait, resolveColour } from "../../../src/index.js";
import { ringGrid, ringWords } from "../../fixtures/ring.js";

document.documentElement.classList.add(new URLSearchParams(location.search).get("css") ?? "hex");
const canvas = document.querySelector("canvas")!;
let draws = 0;
const portrait = createWordPortrait(canvas, {
  grid: ringGrid,
  words: ringWords,
  font: "monospace",
  onFirstDraw: () => (document.body.dataset.drawn = String(++draws)),
});
Object.assign(window, { portrait, resolveColour, pixels: () => canvas.toDataURL() });
