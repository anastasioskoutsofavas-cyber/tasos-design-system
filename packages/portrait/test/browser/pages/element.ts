// The <word-portrait> element, set up as the query string says:
//   data=json  its words in a JSON script inside it; otherwise set as properties
//   shape=1    a shape that isn't its grid's, set as a property or in the JSON script
//   light=…    its light attribute
//   move=1     taken out of the page and put back after its first draw
//   still=1    with a still picture, its alt text alt=…; wait=1 holds its words back until window.give() is called
import "../../../src/element.js";
import type { WordPortraitElement } from "../../../src/element.js";
import { ringGrid, ringWords } from "../../fixtures/ring.js";

const q = new URLSearchParams(location.search);
document.documentElement.classList.add(q.get("css") ?? "hex");
const el = document.createElement("word-portrait") as WordPortraitElement;
el.setAttribute("font", "monospace");
el.setAttribute("label", "A ring drawn in words");
if (q.has("light")) el.setAttribute("light", q.get("light")!);
if (q.get("still") === "1") {
  const img = document.createElement("img");
  img.slot = "still";
  img.alt = q.get("alt") ?? "";
  img.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#999"/></svg>');
  el.append(img);
}
const shape = q.has("shape") ? { depth: "..", back: 0, front: 1, col: 0, row: 0 } : undefined;
const give = () => {
  if (q.get("data") === "json") {
    const s = document.createElement("script");
    s.type = "application/json";
    s.textContent = JSON.stringify({ grid: ringGrid, words: ringWords, shape });
    el.append(s);
  } else {
    el.grid = ringGrid;
    el.words = ringWords;
    el.shape = shape;
  }
};

// Counts the canvas's paper fills, one a frame, so a test can tell one engine from two.
let fills = 0;
const fillRect = CanvasRenderingContext2D.prototype.fillRect;
CanvasRenderingContext2D.prototype.fillRect = function (...a: Parameters<typeof fillRect>) {
  if (this.canvas === el.shadowRoot?.querySelector("canvas")) fills++;
  return fillRect.apply(this, a);
};

new MutationObserver(() => {
  if (!el.hasAttribute("data-drawn") || document.body.dataset.drawn) return;
  document.body.dataset.drawn = "1";
  if (q.get("move") === "1") {
    el.remove();
    document.body.append(el);
  }
}).observe(el, { attributes: true, attributeFilter: ["data-drawn"] });

Object.assign(window, {
  give,
  fills: () => fills,
  pixels: () => el.shadowRoot!.querySelector("canvas")!.toDataURL(),
});

// Last, once the page is listening: the element draws its first frame as it connects.
if (q.get("wait") !== "1") give();
document.body.append(el);
