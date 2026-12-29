/*
 * <word-portrait>: the portrait on any page, with no framework. Its words come as properties (grid, words) or from a
 * JSON script inside it, <script type="application/json">{"grid": "…", "words": [["Ada", "name"], …]}</script>. So does
 * the head's shape in depth (shape), if it has one.
 * A child in slot="still", a still picture, shows until the first frame is drawn, and is all there is without
 * JavaScript. Attributes: light (0 to 1), label (what a screen reader hears), font (a CSS font family list), turn ("off"
 * keeps the head facing front), roll (words turn over by themselves now and then, while the pointer rests).
 * Importing this module defines the element in a browser, and does nothing on a server.
 */
import { DEFAULT_LABEL, mountPortrait, type Mounted } from "./mount.js";
import type { Shape, Words } from "./types.js";

const STYLE = `
:host { display: block; position: relative; }
canvas { display: block; width: 100%; }
::slotted([slot="still"]) { position: absolute; inset: 0; width: 100%; height: 100%; }
:host([data-drawn]) ::slotted([slot="still"]) { display: none; }
`;

/** The data from a JSON script inside the element, or nothing where there's none or it doesn't parse. */
function scriptData(host: HTMLElement): { grid?: string; words?: Words; shape?: Shape } {
  const script = host.querySelector(':scope > script[type="application/json"]');
  if (!script?.textContent) return {};
  try {
    const data = JSON.parse(script.textContent) as { grid?: unknown; words?: unknown; shape?: unknown };
    return {
      grid: typeof data.grid === "string" ? data.grid : undefined,
      words: Array.isArray(data.words) ? (data.words as Words) : undefined,
      shape: data.shape && typeof data.shape === "object" ? (data.shape as Shape) : undefined,
    };
  } catch {
    return {};
  }
}

/** A number from an attribute, or nothing where it isn't one. */
const numberOf = (value: string | null) => {
  const n = value === null ? NaN : Number(value);
  return Number.isFinite(n) ? n : undefined;
};

function define() {
  class WordPortraitElement extends HTMLElement {
    static observedAttributes = ["light", "label", "font", "turn", "roll"];
    #grid?: string;
    #words?: Words;
    #shape?: Shape;
    #mounted?: Mounted;
    #canvas: HTMLCanvasElement;
    #children = new MutationObserver(() => this.#start());

    constructor() {
      super();
      const root = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = STYLE;
      const slot = document.createElement("slot");
      slot.name = "still";
      // The canvas has the name: the still picture is never read beside it, whatever its alt says.
      const still = document.createElement("div");
      still.setAttribute("aria-hidden", "true");
      still.append(slot);
      this.#canvas = document.createElement("canvas");
      this.#canvas.setAttribute("part", "canvas");
      this.#canvas.setAttribute("role", "img");
      root.append(style, still, this.#canvas);
    }

    /** The grid: rows of base-36 strengths, "." for empty. Set it, or put it in the JSON script. */
    get grid() {
      return this.#grid ?? scriptData(this).grid;
    }
    set grid(value: string | undefined) {
      this.#grid = value;
      this.#start();
    }

    /** The words, each with its kind. Set them, or put them in the JSON script. */
    get words() {
      return this.#words ?? scriptData(this).words;
    }
    set words(value: Words | undefined) {
      this.#words = value;
      this.#start();
    }

    /** The head's shape in depth, made for the grid; without one it is guessed. Set it, or put it in the JSON script. */
    get shape() {
      return this.#shape ?? scriptData(this).shape;
    }
    set shape(value: Shape | undefined) {
      this.#shape = value;
      this.#start();
    }

    connectedCallback() {
      this.#label();
      this.#children.observe(this, { childList: true, subtree: true, characterData: true });
      this.#start();
    }

    disconnectedCallback() {
      this.#children.disconnect();
      this.#stop();
    }

    attributeChangedCallback(name: string) {
      if (name === "label") this.#label();
      else if (name !== "font" && this.#mounted) this.#mounted.set(this.#how());
      else this.#start();
    }

    #label() {
      this.#canvas.setAttribute("aria-label", this.getAttribute("label") || DEFAULT_LABEL);
    }

    /** What can change while it is drawn, from its attributes. */
    #how() {
      return { light: numberOf(this.getAttribute("light")), turn: this.getAttribute("turn") !== "off", roll: this.hasAttribute("roll") };
    }

    #stop() {
      this.#mounted?.();
      this.#mounted = undefined;
    }

    /** One engine at most: whatever was drawing stops, and a new one starts if the element has all it needs. */
    #start() {
      this.#stop();
      const grid = this.grid;
      const words = this.words;
      if (!this.isConnected || !grid || !words?.length) return;
      this.#mounted = mountPortrait(this.#canvas, {
        grid,
        words,
        shape: this.shape,
        ...this.#how(),
        font: this.getAttribute("font") || undefined,
        pointerTarget: this,
        onFirstDraw: () => this.setAttribute("data-drawn", ""),
      });
    }
  }
  if (!customElements.get("word-portrait")) customElements.define("word-portrait", WordPortraitElement);
  return WordPortraitElement;
}

/** The element's class, defined as word-portrait; undefined on a server, where there are no elements. */
export const WordPortraitElement = typeof HTMLElement === "undefined" ? undefined : define();
export type WordPortraitElement = InstanceType<NonNullable<ReturnType<typeof define>>>;

declare global {
  interface HTMLElementTagNameMap {
    "word-portrait": WordPortraitElement;
  }
}
