// Runs in the page: what one element looks like, in Figma's words. It is sent there whole with read-paint.mjs's two, so
// it uses nothing else outside itself. Numbers are the browser's own, colours are as it writes them, and each value names
// the CSS property it is.
import { readGradients, readShadows } from "./read-paint.mjs";

/**
 * @typedef {{ n: number | string, css: string, says?: string }} RawValue
 * @typedef {{ c: string, css: string, says?: string }} RawColour
 * @typedef {{
 *   fields: Record<string, RawValue>, fills: RawColour[], strokes: RawColour[], notes: string[], path?: string, painted?: boolean, over?: number,
 *   ring?: { fields: Record<string, RawValue>, strokes: RawColour[], half?: number[] }, wears?: string[], its?: Record<string, RawValue>,
 *   flats?: Record<string, { spread: RawValue, colour: RawColour, text: string, inset?: boolean, covers?: boolean }>,
 *   gradients?: Record<string, import("./read-paint.mjs").RawGradient>, shadows?: Record<string, import("./read-paint.mjs").RawShadow>, spills?: boolean, cut?: RawColour[],
 * }} Raw `over`: standing in a line of text, how much further it reaches in Figma, above and below, where a box is as tall as its line. A drawing in several colours has them in its `path`, and `painted`.
 *   `flats`: its shadows that are neither soft nor moved, `shadows` the others, each by its place in the list, which stays when another comes or goes;
 *   `spills`: something it holds shows past its edge; `cut`: the CSS cuts its background to its words, and this is its colour
 */

/**
 * @param {Element} el
 * @param {import("./measure.mjs").Kind} kind
 * @param {boolean} [quick] without what no token can change
 * @returns {Raw}
 */
export function readLayer(el, kind, quick) {
  const s = getComputedStyle(el);
  const typed = el.computedStyleMap();
  /** @type {Raw} */
  const raw = { fields: {}, fills: [], strokes: [], notes: [] };
  const { fields } = raw;
  const seen = (/** @type {string} */ c) => c !== "none" && c !== "transparent" && !/^rgba\(.*, 0\)$|\/ 0\)$/.test(c);
  const SIDES = ["top", "right", "bottom", "left"];
  // What changes the look of a layer as a whole.
  const WHOLE = ["filter", "mask-image", "clip-path", "mix-blend-mode", "zoom"];
  /** What of these does something: that it does nothing, a browser says in one of these ways. @param {string[]} css */
  const doing = (css) => css.filter((c) => !/^(|normal|none|0px|1|100%|horizontal-tb|auto)$/.test(s.getPropertyValue(c)));
  /** How wide a line is at a side. The browser gives one that isn't drawn a width of its own, so its style is asked first. @param {CSSStyleDeclaration} d @param {string} side */
  const lineAt = (d, side) => (/none|hidden/.test(d.getPropertyValue(`border-${side}-style`)) ? 0 : parseFloat(d.getPropertyValue(`border-${side}-width`)));
  /** A colour as red, green and blue, whatever space it is written in: what a token is read as, too. */
  const rgb = (/** @type {string} */ c) => {
    if (!/^(?!rgba?\(|url\()[a-z-]+\(/.test(c)) return c;
    const probe = document.createElement("i");
    probe.style.setProperty("color", `color(from ${c} srgb r g b / alpha)`, "important");
    document.documentElement.append(probe);
    const as = getComputedStyle(probe).color;
    probe.remove();
    return as;
  };

  if (s.opacity !== "1") fields.opacity = { n: Number(s.opacity), css: "opacity" };
  if (kind === "text") {
    fields.fontFamily = { n: s.fontFamily, css: "font-family" };
    fields.fontSize = { n: parseFloat(s.fontSize), css: "font-size" };
    fields.lineHeight = s.lineHeight === "normal" ? { n: "AUTO", css: "line-height" } : { n: parseFloat(s.lineHeight), css: "line-height" };
    fields.fontWeight = { n: Number(s.fontWeight), css: "font-weight" };
    if (s.letterSpacing !== "normal") fields.letterSpacing = { n: (parseFloat(s.letterSpacing) * (s.letterSpacing.endsWith("%") ? parseFloat(s.fontSize) : 100)) / 100, css: "letter-spacing" };
    underline();
    const cased = { uppercase: "UPPER", lowercase: "LOWER", capitalize: "TITLE" }[s.textTransform];
    if (cased) fields.textCase = { n: cased, css: "text-transform" };
    const align = { start: s.direction === "rtl" ? "RIGHT" : undefined, center: "CENTER", right: "RIGHT", end: s.direction === "rtl" ? "LEFT" : "RIGHT", justify: "JUSTIFIED" }[s.textAlign];
    if (align) fields.textAlignHorizontal = { n: align, css: "text-align" };
    // Words on several lines break where their block ends, and it is the block that cuts them short.
    let block = el;
    while (getComputedStyle(block).display === "inline" && block.parentElement) block = block.parentElement;
    const b = getComputedStyle(block);
    const tops = new Set();
    for (const n of el.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE || !n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width) tops.add(Math.round(r.top));
    }
    if (tops.size > 1) {
      const sides = ["padding-left", "padding-right", "border-left-width", "border-right-width"].reduce((n, p) => n + parseFloat(b.getPropertyValue(p)), 0);
      fields.width = { n: block.getBoundingClientRect().width - sides, css: "", says: "where its lines end" };
    }
    if (s.fontStyle !== "normal") raw.notes.push("Its words are in italics; they are drawn upright.");
    const cuts = (/** @type {string} */ css) => (block === el ? { css } : { css: "", says: `the <${block.localName}> round it cuts it short (${css})` });
    if (b.textOverflow === "ellipsis") fields.textTruncation = { n: "ENDING", ...cuts("text-overflow") };
    if (/^\d+$/.test(b.webkitLineClamp)) {
      fields.textTruncation = { n: "ENDING", ...cuts("-webkit-line-clamp") };
      fields.maxLines = { n: Number(b.webkitLineClamp), ...cuts("-webkit-line-clamp") };
    }
    raw.wears = Object.entries({
      "a background": (seen(s.backgroundColor) || s.backgroundImage !== "none") && s.backgroundClip.split(", ").some((c) => c !== "text"),
      padding: SIDES.some((side) => parseFloat(s.getPropertyValue(`padding-${side}`))),
      "a line round it": SIDES.some((side) => lineAt(s, side)) || s.boxShadow !== "none",
      "a turn or another size (transform)": [s.transform, s.rotate, s.scale].some((v) => v !== "none"),
    }).flatMap(([what, has]) => (has ? [what] : []));
    const does = doing(["font-variant", "font-feature-settings", "font-variation-settings", "font-stretch", "word-spacing", "text-indent", "text-shadow", "writing-mode", "-webkit-text-stroke-width", "text-box-trim", ...WHOLE, ...(tops.size > 1 ? ["text-wrap-style"] : [])]);
    if (does.length) raw.notes.push(`What ${does.join(" and ")} does to its words isn't drawn.`);
    if (s.display !== "inline" && /^[\d.]+px$/.test(String(typed.get("width")))) raw.its = { width: { n: el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), css: "width" } };
    before("words");
    const start = document.createRange();
    start.setStart(block, 0);
    start.setEnd(el, 0);
    if (!quick && !start.toString().trim()) {
      for (const part of ["letter", "line"]) {
        const first = getComputedStyle(block, `::first-${part}`);
        const differs = ["font-family", "font-size", "font-weight", "font-style", "font-variant", "color", "letter-spacing", "text-transform"].some((css) => first.getPropertyValue(css) !== b.getPropertyValue(css));
        if (differs || first.float !== "none" || seen(first.backgroundColor) || first.backgroundImage !== "none") raw.notes.push(`Its first ${part} looks otherwise (::first-${part}), which isn't drawn.`);
      }
    }
    const ink = el.matches("input,textarea") && !(/** @type {HTMLInputElement} */ (el).value) ? getComputedStyle(el, "::placeholder") : s;
    raw.fills.push({ c: rgb(ink.webkitTextFillColor), css: ink.webkitTextFillColor === ink.color ? "color" : "-webkit-text-fill-color" });
    if (s.backgroundClip.split(", ").includes("text")) {
      raw.cut = s.backgroundClip.endsWith("text") && seen(s.backgroundColor) ? [{ c: rgb(s.backgroundColor), css: "background-color" }] : [];
      // It lies behind their element from edge to edge, and their layer is only as large as they are, or as their lines are let.
      const box = el.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(el);
      const { x, y, width, height } = words.getBoundingClientRect();
      const tall = fields.lineHeight.n === "AUTO" ? height : Number(fields.lineHeight.n) * Math.max(1, tops.size);
      const side = parseFloat(s.paddingLeft) + lineAt(s, "left");
      const on = { ...(fields.width || raw.its ? { x: side, width: Number((fields.width ?? raw.its?.width)?.n) } : { x: x - box.x, width }), y: y - box.y - (tall - height) / 2, height: tall };
      const { gradients, notes } = readGradients(s, { box, on, words: true, quick, rgb });
      raw.gradients = gradients;
      raw.notes.push(...notes);
    } else if (!seen(ink.webkitTextFillColor)) {
      let round = el.parentElement;
      while (round && !getComputedStyle(round).backgroundClip.includes("text")) round = round.parentElement;
      if (round) raw.notes.push(`Its words show the background of the <${round.localName}> round it (background-clip), which isn't drawn. Map that one as the text.`);
    }
    return raw;
  }

  /** What stands before and after what an element holds, by its CSS alone. */
  function before(/** @type {string} */ what) {
    for (const which of ["::before", "::after"]) {
      const p = getComputedStyle(el, which);
      if (["none", "normal"].includes(p.content) || p.display === "none" || p.opacity === "0" || p.visibility !== "visible") continue;
      const size = parseFloat(p.width) > 0 && parseFloat(p.height) > 0;
      const line = SIDES.some((side) => lineAt(p, side));
      const paints = (size || line) && (seen(p.backgroundColor) || p.backgroundImage !== "none" || line || p.boxShadow !== "none");
      const room = size && !/absolute|fixed/.test(p.position);
      if (!/^(""|none)?$/.test(p.content.replace(/ \/ .*/, "")) || paints || room) raw.notes.push(`What its CSS puts ${which === "::before" ? "before" : "after"} its ${what} (${which}) isn't drawn.`);
    }
    if (s.display.includes("list-item") && s.listStyleType !== "none") raw.notes.push("Its marker (list-style) isn't drawn.");
  }

  /**
   * The line under words, or through them. The element that has it draws it through all it holds, but not into a box of its
   * own in the line, or one out of the flow.
   */
  function underline() {
    const at = { underline: "under", "line-through": "through", overline: "over" };
    /** @type {{ line: keyof typeof at, e: Element, d: CSSStyleDeclaration }[]} The nearest first. */
    const lines = [];
    for (let e = /** @type {Element | null} */ (el); e; e = e.parentElement) {
      const d = getComputedStyle(e);
      for (const line of /** @type {(keyof typeof at)[]} */ (d.textDecorationLine.split(" "))) if (at[line] && d.display !== "contents" && seen(d.textDecorationColor)) lines.push({ line, e, d });
      if (/^(-webkit-)?inline-|^ruby-text/.test(d.display) || d.float !== "none" || /absolute|fixed/.test(d.position)) break;
    }
    const drawn = lines.find(({ line }) => line !== "overline");
    for (const line of new Set(lines.map((l) => l.line))) if (line !== drawn?.line) raw.notes.push(`Its words have a line ${at[line]} them${drawn ? " too" : ""}, which isn't drawn.`);
    if (!drawn) return;
    const { line, e, d } = drawn;
    const from = (/** @type {string} */ css) => (e === el ? { css } : { css: "", says: `the <${e.localName}> round it has it` });
    const under = line === "underline";
    const thick = d.textDecorationThickness;
    const size = parseFloat(d.fontSize);
    fields.textDecoration = { n: under ? "UNDERLINE" : "STRIKETHROUGH", ...from("text-decoration-line") };
    // Figma keeps a distance and a thickness for an underline only.
    const own = [rgb(d.textDecorationColor) !== rgb(s.color) && "colour", d.textDecorationStyle !== "solid" && "pattern", !under && /^[\d.]/.test(thick) && "thickness"].filter(Boolean);
    if (own.length) raw.notes.push(`The line ${at[line]} its words has a ${own.join(" and a ")} of its own; it is drawn plain, in the words' colour.`);
    if (!under) return;
    const away = d.textUnderlineOffset;
    if (/^-?[\d.]+(px|%)$/.test(away)) fields.textDecorationOffset = { n: away.endsWith("%") ? (parseFloat(away) * size) / 100 : parseFloat(away), ...from("text-underline-offset") };
    // Left to itself, the browser draws a tenth of the letters' size, in whole points of the screen. The font's own, Figma asks for too.
    if (thick === "auto") fields.textDecorationThickness = { n: Math.floor(Math.max(1, size / 10) * devicePixelRatio) / devicePixelRatio, css: "", says: `the browser's own for letters of ${size}px` };
    else if (/^[\d.]/.test(thick)) fields.textDecorationThickness = { n: thick.endsWith("%") ? (parseFloat(thick) * size) / 100 : parseFloat(thick), ...from("text-decoration-thickness") };
    // And half as far below the words as the line is thick before that, where Figma would go by the font.
    const whole = thick === "auto" ? Math.max(1, size / 10) : Number(fields.textDecorationThickness?.n);
    if (away === "auto" && whole) fields.textDecorationOffset = { n: Math.max(1, Math.ceil((whole * devicePixelRatio) / 2)) / devicePixelRatio, css: "", says: `the browser's own for a line of ${fields.textDecorationThickness.n}px` };
  }

  const px = (/** @type {string[]} */ ...names) => names.reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0);
  // A size is a layer's own only when its CSS sets it; otherwise its content, or its place, makes it.
  for (const [field, css] of /** @type {const} */ ([["width", "width"], ["height", "height"], ["minWidth", "min-width"], ["minHeight", "min-height"], ["maxWidth", "max-width"], ["maxHeight", "max-height"]])) {
    const v = String(typed.get(css));
    const round = s.boxSizing === "border-box" || kind === "shape" ? 0 : (/width/.test(css) ? ["left", "right"] : ["top", "bottom"]).reduce((n, side) => n + px(`padding-${side}`, `border-${side}-width`), 0);
    const used = parseFloat(s.getPropertyValue(css));
    const own = field === "width" || field === "height";
    if (own && s.display === "inline" && !el.matches("svg,img,video,canvas,input,select,textarea")) continue;
    if (own && /^[\d.]+px$/.test(v) && Math.abs(used - parseFloat(v)) > 0.5) {
      fields[field] = { n: used + round, css: "", says: `as it is drawn; its CSS says ${v}` };
    } else if (/^[\d.]+px$/.test(v)) {
      if (parseFloat(v) || field === "width" || field === "height") fields[field] = { n: parseFloat(v) + round, css, ...(round ? { says: "with its padding and border" } : {}) };
    } else if (field === "maxWidth" && v !== "none" && el instanceof HTMLElement) {
      // A share of its place: what it comes to where it is drawn.
      fields[field] = { n: given(el, { "max-width": "none", width: v }, () => parseFloat(s.width)) + round, css, says: "worked out where it is drawn" };
    }
  }
  if (kind !== "shape") before("content");
  // What a browser cuts off in a field is only its own words: nothing a layer holds, and not its ring.
  if (kind !== "shape" && s.overflowX !== "visible" && !el.matches("svg, input, select, textarea")) fields.overflow = { n: "HIDDEN", css: "overflow-x" };
  const turned = /^matrix\(([^,]+), ([^,]+), ([^,]+), ([^,]+),/.exec(s.transform);
  if (s.transform.startsWith("matrix3d") || (turned && turned.slice(1).join() !== "1,0,0,1") || s.rotate !== "none" || s.scale !== "none") {
    raw.notes.push("It is turned or made larger or smaller (transform), which isn't drawn.");
  }

  if (kind === "shape") {
    const svg = /** @type {SVGSVGElement} */ (el);
    const box = svg.viewBox?.baseVal;
    const shown = parseFloat(s.width);
    const by = box?.width && shown ? shown / box.width : 1;
    const copy = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
    const DRAWS = "path,circle,rect,line,polyline,polygon,ellipse";
    const KEPT = "defs,clipPath,mask,symbol,pattern,marker";
    /** A colour as Figma reads it in a drawing: color(srgb …) would come out black. @param {string} c */
    const written = (c) => {
      const [r, g, b, a = 1] = (/^color\(srgb ([^)]*)\)$/.exec(rgb(c))?.[1] ?? "").split(/[ /]+/).map((n) => Math.min(1, Math.max(0, Number(n) || 0)));
      const all = [r, g, b].map((n) => Math.round(n * 255)).join(", ");
      return g === undefined ? rgb(c) : a < 1 ? `rgba(${all}, ${a})` : `rgb(${all})`;
    };
    const copies = copy.querySelectorAll(DRAWS);
    // Each element beside its copy, before any is taken out.
    const both = [...svg.querySelectorAll("*")].map((e, i) => /** @type {const} */ ([e, copy.querySelectorAll("*")[i]]));
    let dashed = false;
    // What paints a drawing is asked of its pieces, since that is where a stylesheet may say it.
    const pieces = [...svg.querySelectorAll(DRAWS)].flatMap((e, i) => {
      const p = getComputedStyle(e);
      const [fill, stroke] = [seen(p.fill) ? rgb(p.fill) : "none", seen(p.stroke) && parseFloat(p.strokeWidth) ? rgb(p.stroke) : "none"];
      if (e.closest(KEPT)) {
        // What cuts a drawing isn't painted like the rest of it. A mask's own colours say how much it shows; of a clip path only the shape counts.
        const cuts = e.closest("mask,clipPath");
        const own = cuts?.localName === "mask" ? { fill, stroke, "stroke-width": String(parseFloat(p.strokeWidth)) } : cuts ? { fill: "#fff", stroke: "none" } : {};
        for (const [a, v] of Object.entries(own)) if (!v.startsWith("url")) copies[i].setAttribute(a, /^(fill|stroke)$/.test(a) && v !== "none" && v !== "#fff" ? written(v) : v);
        return [];
      }
      if (stroke !== "none" && p.strokeDasharray !== "none") dashed = true;
      if ((fill === "none" && stroke === "none") || p.display === "none" || p.visibility === "hidden") {
        copies[i].remove();
        return [];
      }
      const faint = [p.opacity, p.fillOpacity, p.strokeOpacity];
      return [{ copy: copies[i], fill, stroke, line: stroke === "none" ? 0 : parseFloat(p.strokeWidth), faint, join: p.strokeLinejoin, cap: p.strokeLinecap }];
    });
    const [one] = pieces;
    const alike = pieces.every((p) => p.fill === one.fill && p.stroke === one.stroke && p.line === one.line && p.faint.every((n) => n === "1") && !/^url/.test(p.fill + p.stroke));
    const linked = /#/.test(copy.innerHTML);
    const PLAIN = { "stroke-dasharray": "none", "stroke-dashoffset": "0px", "fill-rule": "nonzero", "clip-rule": "nonzero" };
    for (const [e, c] of both) {
      const own = getComputedStyle(e);
      if (e.localName === "stop") {
        c.setAttribute("stop-color", written(own.stopColor));
        c.setAttribute("stop-opacity", own.stopOpacity);
        c.removeAttribute("style");
      }
      if (e.closest(KEPT)) continue;
      if (own.display === "none") c.remove();
      for (const [a, none] of Object.entries(PLAIN)) if (own.getPropertyValue(a) !== none) c.setAttribute(a, own.getPropertyValue(a).replace(/px/g, ""));
      if (!e.matches(DRAWS) && own.opacity !== "1") c.setAttribute("opacity", own.opacity);
      if (own.transform !== "none" && !e.hasAttribute("transform")) raw.notes.push("A piece of it is turned or moved by a stylesheet (transform), which isn't drawn.");
    }
    for (const e of [copy, ...copy.querySelectorAll("*")]) {
      if (e.closest(KEPT)) continue;
      for (const a of [...e.attributes]) if (/^(class|style|role|focusable|aria-.*|data-.*)$/.test(a.name) || (a.name === "id" && !linked)) e.removeAttribute(a.name);
      if (alike) for (const a of ["fill", "stroke", "stroke-width"]) e.removeAttribute(a);
    }
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(parseFloat(s.width)));
    copy.setAttribute("height", String(parseFloat(s.height)));
    const { join, cap } = one ?? { join: s.strokeLinejoin, cap: s.strokeLinecap };
    if (join !== "miter") copy.setAttribute("stroke-linejoin", join);
    if (cap !== "butt") copy.setAttribute("stroke-linecap", cap);
    for (const p of pieces) {
      if (p.join !== join) p.copy.setAttribute("stroke-linejoin", p.join);
      if (p.cap !== cap) p.copy.setAttribute("stroke-linecap", p.cap);
    }
    if (seen(s.backgroundColor) || px("padding-left", "padding-right", "padding-top", "padding-bottom")) raw.notes.push("The drawing has a background or room round it of its own, which isn't drawn. Map its element as a frame too.");
    if (!one) raw.notes.push("It has no lines or fills of its own that can be drawn.");
    else if (alike) {
      const says = one.fill === (seen(s.fill) ? rgb(s.fill) : "none") && one.stroke === (seen(s.stroke) ? rgb(s.stroke) : "none") ? undefined : "set on its pieces";
      if (one.fill !== "none") raw.fills.push({ c: one.fill, css: "fill", ...(says ? { says } : {}) });
      if (one.stroke !== "none") {
        raw.strokes.push({ c: one.stroke, css: "stroke", ...(says ? { says } : {}) });
        fields.strokeWeight = { n: one.line * by, css: "stroke-width", ...(by === 1 ? {} : { says: `in a drawing ${box.width} wide, shown at ${shown}` }) };
      }
    } else {
      raw.painted = true;
      raw.notes.push("It is drawn in several colours, as they are now: none is tied to a variable.");
      for (const { copy: e, fill, stroke, line, faint } of pieces) {
        // A pattern or a gradient of its own stays as its markup has it.
        for (const [a, v] of [["fill", fill], ["stroke", stroke], ["stroke-width", String(line)], ["opacity", faint[0]], ["fill-opacity", faint[1]], ["stroke-opacity", faint[2]]]) {
          if (v === "1" && /opacity/.test(a)) e.removeAttribute(a);
          else if (!/^url/.test(v)) e.setAttribute(a, /^(fill|stroke)$/.test(a) ? written(v) : v);
        }
      }
    }
    const does = doing(WHOLE);
    if (does.length) raw.notes.push(`What ${does.join(" and ")} does to it isn't drawn.`);
    if (dashed) raw.notes.push("Its line is dashed (stroke-dasharray), and Figma cuts it elsewhere: a ring comes out in four pieces. Draw what shows of it as a path of its own.");
    if (copy.querySelector("use")) raw.notes.push("It shows a drawing kept elsewhere in the page (use), which isn't drawn.");
    raw.path = copy.outerHTML;
    return raw;
  }

  for (const side of ["Left", "Right", "Top", "Bottom"]) {
    const css = `padding-${side.toLowerCase()}`;
    const n = parseFloat(s.getPropertyValue(css));
    if (n) fields[`padding${side}`] = { n, css };
  }
  layout();

  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"].map((c) => `border-${c}-radius`);
  const round = (/** @type {string} */ v) => (v.includes("%") ? (parseFloat(v) >= 50 ? 9999 : (parseFloat(v) / 100) * el.getBoundingClientRect().width) : parseFloat(v));
  const drawnAs = el.getBoundingClientRect();
  // How square a corner is: 1 is round, 2 a squircle. A browser that doesn't know the property says nothing of it.
  const power = (/** @type {string} */ c) => {
    const v = s.getPropertyValue(c.replace("border", "corner").replace("radius", "shape"));
    const by = /^superellipse\((-?)(infinity|[\d.]+)\)$/.exec(v);
    return by ? Number(`${by[1]}${by[2] === "infinity" ? "Infinity" : by[2]}`) : ({ squircle: 2, square: Infinity, bevel: 0, scoop: -1, notch: -Infinity }[v] ?? 1);
  };
  const own = corners.map((c) => round(s.getPropertyValue(c)));
  const powers = [...new Set(corners.filter((_, i) => own[i]).map(power))];
  const squarish = powers.length === 1 && powers[0] > 1 ? powers[0] : 0;
  if (powers.some((p) => p !== 1) && !squarish) raw.notes.push("Its corners aren't round (corner-shape); they are drawn round.");
  // Figma smooths a round corner into its sides. The one that goes through the same point halfway is smaller, and one that doesn't fit is made to first.
  const by = squarish && (1 - 2 ** (-1 / 2 ** squarish)) / (1 - Math.SQRT1_2);
  const fit = Math.min(1, ...[[0, 1, drawnAs.width], [2, 3, drawnAs.width], [0, 2, drawnAs.height], [1, 3, drawnAs.height]].map(([a, b, size]) => size / (own[a] + own[b] || size)));
  const radii = squarish ? own.map((r) => r * fit * by) : own;
  const squared = squarish ? { says: "squarish (corner-shape), which Figma draws from a smaller corner and smooths" } : {};
  if (by) {
    fields.cornerSmoothing = { n: Math.min(1, 1 / by - 1), css: "corner-shape" };
    if (by < 0.5) raw.notes.push("Its corners are squarer (corner-shape) than Figma draws any; they come close.");
  }
  if (radii.every((r) => r === radii[0])) {
    if (radii[0]) fields.cornerRadius = { n: radii[0], css: corners[0], ...squared };
  } else corners.forEach((c, i) => void (fields[["topLeft", "topRight", "bottomLeft", "bottomRight"][i] + "Radius"] = { n: radii[i], css: c, ...squared }));
  if (corners.some((c) => / /.test(s.getPropertyValue(c)) || (/%/.test(s.getPropertyValue(c)) && Math.abs(drawnAs.width - drawnAs.height) > 1))) raw.notes.push("Its corners are ovals: they reach further one way than the other. Figma draws them round.");

  const width = (/** @type {string} */ side) => ({ n: lineAt(s, side.toLowerCase()), css: `border-${side.toLowerCase()}-width` });
  const lines = ["Top", "Right", "Bottom", "Left"].filter((side) => width(side).n > 0);
  const shown = lines.filter((side) => seen(s.getPropertyValue(`border-${side.toLowerCase()}-color`)));
  // One that nobody sees takes its room all the same: as a line of no colour, or beside one that is seen, as padding.
  const sides = shown.length ? shown : lines;
  if (shown.length && shown.length < lines.length && !(el.clientWidth && el.clientHeight)) raw.notes.push("It is an arrow made of its own lines, which are drawn as a bar.");
  for (const side of lines) if (!sides.includes(side)) give(side, width(side).n, "a line nobody sees");
  if (sides.length === 4 && sides.every((side) => width(side).n === width("Top").n)) fields.strokeWeight = width("Top");
  else for (const side of sides) fields[`stroke${side}Weight`] = width(side);
  if (sides.length) {
    const colours = [...new Set(sides.map((side) => s.getPropertyValue(`border-${side.toLowerCase()}-color`)))];
    raw.strokes.push({ c: rgb(colours[0]), css: `border-${sides[0].toLowerCase()}-color` });
    if (colours.length > 1) raw.notes.push("Its sides have lines of different colours; Figma draws one.");
    if (sides.some((side) => s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "solid")) raw.notes.push("Its line isn't solid; it is drawn solid.");
  }

  if (el.matches("img,picture,video,canvas,iframe,object,embed")) raw.notes.push("It is a picture, which isn't drawn.");
  if (s.appearance !== "none" && el.matches("progress,meter,input:is([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=date],[type=time],[type=month],[type=week],[type=datetime-local])")) raw.notes.push("The browser draws it itself, which isn't drawn here.");
  if (s.appearance !== "none" && el.matches("select")) raw.notes.push("The browser draws its arrow itself, and sets its words a little further in: neither is drawn here.");
  if (seen(s.backgroundColor) && !s.backgroundClip.endsWith("text")) raw.fills.push({ c: rgb(s.backgroundColor), css: "background-color" });
  const more = Object.entries({ "mask-image": "none", "clip-path": "none", filter: "none", "backdrop-filter": "none", "mix-blend-mode": "normal", zoom: "1", "border-image-source": "none", "text-shadow": "none" }).filter(([css, none]) => ![none, ""].includes(s.getPropertyValue(css))).map(([css]) => css.replace("-source", ""));
  if (s.backgroundClip.split(", ").some((c) => !/^(border-box|text)$/.test(c)) && (raw.fills.length || s.backgroundImage !== "none") && px("padding-left", "padding-right", "padding-top", "padding-bottom", "border-left-width", "border-right-width", "border-top-width", "border-bottom-width")) more.push("background-clip");
  if (more.length) raw.notes.push(`What ${more.join(" and ")} does to it isn't drawn.`);
  const box = el.getBoundingClientRect();
  if (s.display === "inline" && s.lineHeight !== "normal") {
    const tall = ["line-height", "padding-top", "padding-bottom", "border-top-width", "border-bottom-width"].reduce((n, p) => n + parseFloat(s.getPropertyValue(p)), 0);
    if (tall !== box.height) raw.over = (tall - box.height) / 2;
  }
  const { gradients, notes } = readGradients(s, { box, on: { x: 0, y: -(raw.over ?? 0), width: box.width, height: box.height + 2 * (raw.over ?? 0) }, words: false, quick, rgb });
  raw.gradients = gradients;
  raw.notes.push(...notes);
  for (const [i, { text, colour, x, y, blur, spread, inset }] of readShadows(s).entries()) {
    const flat = !x && !y && !blur;
    // One of nothing, as many a stylesheet keeps in case, is no shadow.
    if (!seen(colour) || (flat && spread <= 0)) continue;
    if (!flat) {
      const size = (/** @type {number} */ n) => ({ n, css: "box-shadow" });
      (raw.shadows ??= {})[i] = { x: size(x), y: size(y), blur: size(blur), spread: size(spread), colour: { c: rgb(colour), css: "box-shadow" }, ...(inset ? { inside: true } : {}) };
      continue;
    }
    // One inside, and deeper than the box, is a tint over it.
    const covers = Boolean(inset) && spread >= Math.max(box.width, box.height) / 2;
    (raw.flats ??= {})[i] = { spread: { n: spread, css: "box-shadow" }, colour: { c: rgb(colour), css: "box-shadow" }, text, ...(inset ? { inset: true } : {}), ...(covers ? { covers } : {}) };
  }

  // What a box that hides what runs over its edge would cut: its words, or something it holds with the ring and the shadow that has.
  if (raw.shadows && !fields.overflow) {
    raw.spills = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || [...el.querySelectorAll("*")].some((e) => {
      const [r, d] = [e.getBoundingClientRect(), getComputedStyle(e)];
      if (!r.width || !r.height || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const ring = d.outlineStyle === "none" ? 0 : parseFloat(d.outlineWidth) + parseFloat(d.outlineOffset);
      const out = Math.max(0, ring, ...readShadows(d).map((c) => (c.inset || !seen(c.colour) ? 0 : c.blur + c.spread + Math.max(Math.abs(c.x), Math.abs(c.y)))));
      return r.left - out < box.left - 0.5 || r.top - out < box.top - 0.5 || r.right + out > box.right + 0.5 || r.bottom + out > box.bottom + 0.5;
    });
  }

  if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) && seen(s.outlineColor)) {
    raw.ring = {
      fields: { strokeWeight: { n: parseFloat(s.outlineWidth), css: "outline-width" }, offset: { n: parseFloat(s.outlineOffset), css: "outline-offset" } },
      strokes: [{ c: rgb(s.outlineColor), css: "outline-color" }],
      ...(-parseFloat(s.outlineOffset) > Math.min(box.width, box.height) / 2 ? { half: [box.width / 2, box.height / 2] } : {}),
    };
    const out = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
    for (const f of ["cornerRadius", "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"]) {
      const corner = fields[f];
      if (corner) raw.ring.fields[f] = !corner.n || Number(corner.n) >= 9999 || !out ? { ...corner } : { n: Math.max(0, Number(corner.n) + out), css: corner.css, says: "as the browser rounds an outline" };
    }
    if (fields.cornerSmoothing) raw.ring.fields.cornerSmoothing = { ...fields.cornerSmoothing };
    if (s.outlineStyle !== "solid") raw.notes.push(`Its outline isn't solid (${s.outlineStyle}); it is drawn solid.`);
  }
  return raw;

  /** What is measured while an element has other styles, for a moment. @template T @param {Element} e @param {Record<string, string>} styles @param {() => T} measure */
  function given(e, styles, measure) {
    const was = e.getAttribute("style");
    for (const [p, v] of Object.entries(styles)) /** @type {HTMLElement} */ (e).style.setProperty(p, v, "important");
    const found = measure();
    if (was === null) e.toggleAttribute("style", false);
    else e.setAttribute("style", was);
    return found;
  }

  /** Makes room at an edge part of the padding there. @param {string} side @param {number} n @param {string} what */
  function give(side, n, what) {
    const field = `padding${side}`;
    const has = fields[field];
    if (Math.abs(n) < 0.05) return;
    const sum = Math.round((Number(has?.n ?? 0) + n) * 100) / 100;
    if (sum > 0) fields[field] = { n: sum, css: has?.css ?? "", says: [has?.says, has ? `with ${what}` : what].filter(Boolean).join(", ") };
    else delete fields[field];
  }

  /** How what it holds is laid out: what the CSS of a flex row says, or else what is seen of anything simple enough. */
  function layout() {
    if (el instanceof SVGElement) return;
    if (s.display === "contents") return void raw.notes.push("It has no box of its own (display: contents). Map what is in it instead.");
    if (s.display === "inline" && !el.childElementCount) return;
    const DIFFER = "The gaps between what it holds differ; Figma has one for all.";
    const OTHERWISE = "One of the things it holds stands otherwise than the rest (align-self), which isn't drawn.";
    const APART = "What it holds stands away from its edges by margins of its own, which aren't drawn.";
    const flex = /flex/.test(s.display);
    const each = [...el.childNodes].flatMap(placed);
    // Its own words are one thing, whatever elements stand among them.
    const items = kind === "lines" && !flex && each.length > 1 ? [together(each)] : each;
    const [first, last] = [items[0], items[items.length - 1]];
    const down = flex ? s.flexDirection.startsWith("column") : items.length > 1 && items.every((b, i) => !i || b.y >= items[i - 1].y + items[i - 1].h - 0.5);
    const along = items.map((b) => (down ? { at: b.y, size: b.h } : { at: b.x, size: b.w }));
    const gaps = along.slice(1).map((b, i) => b.at - along[i].at - along[i].size);
    const even = gaps.every((g) => Math.abs(g - gaps[0]) < 0.1);
    const spaced = (/** @type {number} */ n) => void (fields.itemSpacing = { n: Math.round(n * 100) / 100, css: "", says: "the space between what it holds" });
    const [start, end, before, after] = down ? ["Top", "Bottom", "Left", "Right"] : ["Left", "Right", "Top", "Bottom"];
    const same = (/** @type {number[]} */ all) => all.every((n) => Math.abs(n - all[0]) < 0.5);
    /**
     * The room at each edge that margins make: before the first thing and after the last, and at the sides what all have.
     * @param {(b: Placed, side: string) => number} margin @returns {{ room: Record<string, number>, differ: boolean }}
     */
    const margins = (margin) => {
      const sides = [before, after].map((side) => items.map((b) => Math.max(margin(b, side), -px(`padding-${side.toLowerCase()}`))));
      return { room: { [start]: margin(first, start), [end]: margin(last, end), ...Object.fromEntries([before, after].map((side, i) => [side, same(sides[i]) ? sides[i][0] : 0])) }, differ: !sides.every(same) };
    };
    const MARGIN = "a margin of what it holds";

    if (flex) {
      const at = (/** @type {string} */ v) => (/center|space-(around|evenly)/.test(v) ? "CENTER" : /end|right/.test(v) ? "MAX" : "MIN");
      fields.layoutMode = { n: down ? "VERTICAL" : "HORIZONTAL", css: "display", says: "layout" };
      fields.counterAxisAlignItems = { n: s.alignItems === "baseline" && !down ? "BASELINE" : at(s.alignItems), css: "align-items", says: "layout" };
      // Pushed to the end of the row it is in, a row in Figma fills its place and sets what it holds at the end.
      const pushed = !down && String(typed.get("margin-left")) === "auto";
      fields.primaryAxisAlignItems = { n: s.justifyContent === "space-between" ? "SPACE_BETWEEN" : pushed ? "MAX" : at(s.justifyContent), css: pushed ? "margin-left" : "justify-content", says: "layout" };
      const css = down ? "row-gap" : "column-gap";
      const n = parseFloat(s.getPropertyValue(css)) || 0;
      if (n) fields.itemSpacing = { n, css };
      if (s.flexDirection.endsWith("reverse")) return void raw.notes.push("What it holds is turned round on the page; it is drawn in the order of the code.");
      if (s.flexWrap !== "nowrap" && gaps.some((g) => g < -0.5)) return void raw.notes.push("What it holds runs over more than one line; it is drawn in one.");
      if (along.some((b, i) => i && b.at < along[i - 1].at - 0.5)) return void raw.notes.push("What it holds is turned round on the page; it is drawn in the order of the code.");
      if (first) {
        const { room, differ } = margins((b, side) => b.m[side]);
        for (const [side, n] of Object.entries(room)) give(side, n, MARGIN);
        if (differ) raw.notes.push(APART);
      }
      const auto = (/** @type {Placed} */ b, /** @type {string} */ side) => b.auto.includes(side);
      const word = (/** @type {string} */ n) => ({ n, css: "", says: "a margin that takes what is left (auto)" });
      if (items.length === 1 && first.auto.length) {
        const by = (/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ f) => auto(first, a) && void (fields[f] = word(auto(first, b) ? "CENTER" : "MAX"));
        by(start, end, "primaryAxisAlignItems");
        by(before, after, "counterAxisAlignItems");
        return;
      }
      const pushes = items.flatMap((b) => b.auto);
      if (items.length === 2 && pushes.length === 1 && (auto(last, start) || auto(first, end))) return void (gaps[0] > n + 0.5 && (fields.primaryAxisAlignItems = word("SPACE_BETWEEN")));
      if (pushes.length) return void raw.notes.push("A margin that takes what is left (auto) pushes something it holds, which isn't drawn.");
      const cross = el.getBoundingClientRect()[down ? "width" : "height"] - px(...[before, after].flatMap((side) => [`padding-${side.toLowerCase()}`, `border-${side.toLowerCase()}-width`]));
      const its = (/** @type {Placed} */ b) => at(b.self === "auto" ? s.alignItems : b.self);
      if (items.length && items.every((b) => its(b) === its(items[0]))) {
        if (its(items[0]) !== at(s.alignItems)) fields.counterAxisAlignItems = { n: its(items[0]), css: "", says: "each of what it holds says so (align-self)" };
      } else if (items.some((b) => its(b) !== at(s.alignItems) && cross - (down ? b.w : b.h) > 1)) raw.notes.push(OTHERWISE);
      if (gaps.every((g) => Math.abs(g - n) < 0.1)) return;
      if (!even) raw.notes.push(DIFFER);
      else if (s.justifyContent !== "space-between") spaced(gaps[0]);
      return;
    }

    if (!first && el.matches("select,input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file])")) {
      fields.layoutMode = { n: "HORIZONTAL", css: "", says: "layout" };
      fields.counterAxisAlignItems = { n: "CENTER", css: "", says: "the browser sets a field's words in its middle" };
      return;
    }
    if (!first) return;
    if (!down && gaps.some((g) => g < -0.5)) return void raw.notes.push("What it holds is in neither a row nor a column; it is drawn in a row.");
    const r = el.getBoundingClientRect();
    const [left, top] = [r.x + px("border-left-width", "padding-left"), r.y + px("border-top-width", "padding-top")];
    const [right, bottom] = [r.right - px("border-right-width", "padding-right"), r.bottom - px("border-bottom-width", "padding-bottom")];
    const away = (/** @type {Placed} */ b, /** @type {string} */ side) => ({ Left: b.x - left, Right: right - b.x - b.w, Top: b.y - top, Bottom: bottom - b.y - b.h })[side] ?? 0;
    // A margin can go through its box's edge, and is then outside it.
    const { room, differ } = margins((b, side) => (b.m[side] > 0 ? Math.max(0, Math.min(b.m[side], away(b, side))) : Math.min(0, Math.max(b.m[side], away(b, side)))));
    for (const [side, n] of Object.entries(room)) give(side, n, MARGIN);
    const rest = (/** @type {Placed} */ b, /** @type {string} */ side) => away(b, side) - room[side];
    const stand = (/** @type {string} */ side, /** @type {number} */ n) => {
      give(side, n, "how far what it holds stands from its edge");
      room[side] += n;
    };
    // As tall as what it holds, a box has no room to spare: what is left is a margin's deeper in, or the line's they stand in.
    const spare = ["Top", "Bottom"].map((side) => Math.min(...items.map((b) => rest(b, side))));
    const natural = { height: "auto", "min-height": "0", "align-self": "start", flex: "none", ...(/absolute|fixed/.test(s.position) ? { bottom: "auto" } : {}) };
    if (spare.some((n) => n > 0.5) && Math.abs(given(el, natural, () => el.getBoundingClientRect().height) - r.height) < 0.5) {
      stand("Top", spare[0]);
      stand("Bottom", spare[1]);
    }
    /** Where things stand in the room there is, by what is left before and after each. @param {number[][]} rooms */
    const stands = (rooms) =>
      rooms.every(([a]) => Math.abs(a) <= 0.5) ? "MIN" : rooms.every(([a, b]) => Math.abs(a - b) <= 1) ? "CENTER" : rooms.every(([, b]) => Math.abs(b) <= 0.5) ? "MAX" : undefined;
    if (/grid/.test(s.display) && down && [...el.children].some((c) => !/auto|normal|stretch/.test(getComputedStyle(c).justifySelf) && getComputedStyle(c).justifySelf !== s.justifyItems) && !same(items.map((b) => rest(b, before)))) raw.notes.push(OTHERWISE.replace("align", "justify"));
    const main = stands([[rest(first, start), rest(last, end)]]);
    const cross = stands(items.map((b) => [rest(b, before), rest(b, after)]));
    // Neither at the start, in the middle nor at the end, it stands as far from the start as it does.
    if (!main) stand(start, rest(first, start));
    const alike = (down || items.length === 1) && same(items.map((b) => rest(b, before)));
    if (!cross && alike) stand(before, rest(first, before));
    if (items.length === 1 && (main ?? "MIN") === "MIN" && (cross ?? "MIN") === "MIN") return;
    fields.layoutMode = { n: down ? "VERTICAL" : "HORIZONTAL", css: "display", says: "layout" };
    fields.primaryAxisAlignItems = { n: main ?? "MIN", css: "", says: "layout" };
    fields.counterAxisAlignItems = { n: cross ?? (down || alike ? "MIN" : "BASELINE"), css: "", says: "layout" };
    if (gaps.length && even && gaps[0] > 0.05) spaced(gaps[0]);
    if (!even) raw.notes.push(DIFFER);
    if (down && (differ || (!cross && !alike))) raw.notes.push(APART);
  }

  /** Several things as the one that all of them make. @param {Placed[]} all @returns {Placed} */
  function together(all) {
    const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
    return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y, m: { Left: 0, Right: 0, Top: 0, Bottom: 0 }, auto: [], self: "auto" };
  }

  /**
   * The room each thing in the flow takes: words, and what stands among them, are as tall as their line. One that is moved
   * (translate, or a relative position) still takes it where it was. `m`: its margins; one that takes what is left (auto) is none.
   * @typedef {{ x: number, y: number, w: number, h: number, m: Record<string, number>, auto: string[], self: string }} Placed
   * @param {Node} n @returns {Placed[]}
   */
  function placed(n) {
    const it = n instanceof Element ? n : undefined;
    if (!it && !(n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) return [];
    const c = getComputedStyle(it ?? el);
    if (it && (c.display === "none" || /absolute|fixed/.test(c.position))) return [];
    if (it && c.display === "contents") return [...it.childNodes].flatMap(placed);
    const range = document.createRange();
    range.selectNodeContents(n);
    if (!it && !/pre|break-spaces/.test(c.whiteSpace)) {
      const t = n.textContent ?? "";
      range.setStart(n, t.length - t.trimStart().length);
      range.setEnd(n, t.trimEnd().length);
    }
    const still = { translate: "none", ...(/^matrix\(1, 0, 0, 1,/.test(c.transform) ? { transform: "none" } : {}), ...(c.position === "relative" ? { inset: "auto" } : {}) };
    const r = it ? given(it, still, () => it.getBoundingClientRect()) : range.getBoundingClientRect();
    if (!r.width && !r.height) return [];
    const inline = !it || (c.display === "inline" && !it.matches("svg,img,video,canvas"));
    const over = (inline && (parseFloat(c.lineHeight) - (it ?? range).getClientRects()[0].height) / 2) || 0;
    const m = Object.fromEntries(["Left", "Right", "Top", "Bottom"].map((side) => {
      const css = `margin-${side.toLowerCase()}`;
      const none = !it || String(it.computedStyleMap().get(css)) === "auto" || (inline && /Top|Bottom/.test(side));
      return [side, none ? 0 : parseFloat(c.getPropertyValue(css))];
    }));
    const auto = Object.keys(m).filter((side) => it && String(it.computedStyleMap().get(`margin-${side.toLowerCase()}`)) === "auto");
    return [{ x: r.x, y: r.y - over, w: r.width, h: r.height + 2 * over, m, auto, self: it ? c.alignSelf : "auto" }];
  }
}
