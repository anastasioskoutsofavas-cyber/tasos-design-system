// Runs in the page: what one element looks like, in Figma's words. It is sent there whole, so it uses nothing outside
// itself. Numbers are the browser's own, colours are as it writes them, and each value names the CSS property it is.

/**
 * @typedef {{ n: number | string, css: string, says?: string }} RawValue
 * @typedef {{ c: string, css: string, says?: string }} RawColour
 * @typedef {{
 *   fields: Record<string, RawValue>, fills: RawColour[], strokes: RawColour[], notes: string[], path?: string, painted?: boolean, over?: number,
 *   ring?: { fields: Record<string, RawValue>, strokes: RawColour[] },
 *   flats?: Record<string, { spread: RawValue, colour: RawColour, text: string, inset?: boolean, covers?: boolean }>,
 * }} Raw `over`: standing in a line of text, how much further it reaches in Figma, above and below, where a box is as tall as its line. A drawing in several colours has them in its `path`, and `painted`.
 *   `flats`: its shadows that are neither soft nor moved, each by its place in the list, which stays when another comes or goes
 */

/**
 * @param {Element} el
 * @param {"frame" | "text" | "shape"} kind
 * @returns {Raw}
 */
export function readLayer(el, kind) {
  const s = getComputedStyle(el);
  const typed = el.computedStyleMap();
  /** @type {Raw} */
  const raw = { fields: {}, fills: [], strokes: [], notes: [] };
  const { fields } = raw;
  const seen = (/** @type {string} */ c) => c !== "none" && c !== "transparent" && !/^rgba\(.*, 0\)$|\/ 0\)$/.test(c);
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
    if (s.letterSpacing !== "normal") fields.letterSpacing = { n: parseFloat(s.letterSpacing), css: "letter-spacing" };
    underline();
    const cased = { uppercase: "UPPER", lowercase: "LOWER", capitalize: "TITLE" }[s.textTransform];
    if (cased) fields.textCase = { n: cased, css: "text-transform" };
    const align = { center: "CENTER", right: "RIGHT", end: s.direction === "rtl" ? "LEFT" : "RIGHT", justify: "JUSTIFIED" }[s.textAlign];
    if (align) fields.textAlignHorizontal = { n: align, css: "text-align" };
    // Words on several lines break where their block ends.
    const tops = new Set();
    for (const n of el.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE || !n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width) tops.add(Math.round(r.top));
    }
    if (tops.size > 1) {
      let block = el;
      while (getComputedStyle(block).display === "inline" && block.parentElement) block = block.parentElement;
      const b = getComputedStyle(block);
      const sides = ["padding-left", "padding-right", "border-left-width", "border-right-width"].reduce((n, p) => n + parseFloat(b.getPropertyValue(p)), 0);
      fields.width = { n: block.getBoundingClientRect().width - sides, css: "", says: "where its lines end" };
    }
    if (s.fontStyle !== "normal") raw.notes.push("Its words are in italics; they are drawn upright.");
    if (s.textOverflow === "ellipsis") fields.textTruncation = { n: "ENDING", css: "text-overflow" };
    raw.fills.push({ c: rgb(s.color), css: "color" });
    return raw;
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
    if (d.textUnderlineOffset.endsWith("px")) fields.textDecorationOffset = { n: parseFloat(d.textUnderlineOffset), ...from("text-underline-offset") };
    // Left to itself, the browser draws a tenth of the letters' size, in whole points of the screen. The font's own, Figma asks for too.
    if (thick === "auto") fields.textDecorationThickness = { n: Math.floor(Math.max(1, size / 10) * devicePixelRatio) / devicePixelRatio, css: "", says: `the browser's own for letters of ${size}px` };
    else if (/^[\d.]/.test(thick)) fields.textDecorationThickness = { n: thick.endsWith("%") ? (parseFloat(thick) * size) / 100 : parseFloat(thick), ...from("text-decoration-thickness") };
  }

  const px = (/** @type {string[]} */ ...names) => names.reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0);
  // A size is a layer's own only when its CSS sets it; otherwise its content, or its place, makes it.
  for (const [field, css] of /** @type {const} */ ([["width", "width"], ["height", "height"], ["minWidth", "min-width"], ["minHeight", "min-height"], ["maxWidth", "max-width"], ["maxHeight", "max-height"]])) {
    const v = String(typed.get(css));
    const round = s.boxSizing === "border-box" || kind === "shape" ? 0 : (/width/.test(css) ? ["left", "right"] : ["top", "bottom"]).reduce((n, side) => n + px(`padding-${side}`, `border-${side}-width`), 0);
    if (/^[\d.]+px$/.test(v)) {
      if (parseFloat(v) || field === "width" || field === "height") fields[field] = { n: parseFloat(v) + round, css, ...(round ? { says: "with its padding and border" } : {}) };
    } else if (field === "maxWidth" && v !== "none" && el instanceof HTMLElement) {
      // A share of its place: what it comes to where it is drawn.
      fields[field] = { n: given(el, { "max-width": "none", width: v }, () => parseFloat(s.width)) + round, css, says: "worked out where it is drawn" };
    }
  }
  // What a browser cuts off in a field is only its own words: nothing a layer holds, and not its ring.
  if (kind === "frame" && s.overflowX !== "visible" && !el.matches("input, select, textarea")) fields.overflow = { n: "HIDDEN", css: "overflow-x" };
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
    const copies = copy.querySelectorAll(DRAWS);
    // What paints a drawing is asked of its pieces, since that is where a stylesheet may say it.
    const pieces = [...svg.querySelectorAll(DRAWS)].flatMap((e, i) => {
      if (e.closest("defs,clipPath,mask,symbol,pattern,marker")) return [];
      const p = getComputedStyle(e);
      const [fill, stroke] = [seen(p.fill) ? rgb(p.fill) : "none", seen(p.stroke) && parseFloat(p.strokeWidth) ? rgb(p.stroke) : "none"];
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
    for (const e of [copy, ...copy.querySelectorAll("*")]) {
      for (const a of [...e.attributes]) if (/^(class|style|role|focusable|aria-.*|data-.*)$/.test(a.name) || (a.name === "id" && !linked)) e.removeAttribute(a.name);
      if (alike) for (const a of ["fill", "stroke", "stroke-width"]) e.removeAttribute(a);
    }
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(parseFloat(s.width)));
    copy.setAttribute("height", String(parseFloat(s.height)));
    const { join, cap } = one ?? { join: s.strokeLinejoin, cap: s.strokeLinecap };
    if (join !== "miter") copy.setAttribute("stroke-linejoin", join);
    if (cap !== "butt") copy.setAttribute("stroke-linecap", cap);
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
          else if (!/^url/.test(v)) e.setAttribute(a, v);
        }
      }
    }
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
  const radii = corners.map((c) => round(s.getPropertyValue(c)));
  if (radii.every((r) => r === radii[0])) {
    if (radii[0]) fields.cornerRadius = { n: radii[0], css: corners[0] };
  } else corners.forEach((c, i) => void (fields[["topLeft", "topRight", "bottomLeft", "bottomRight"][i] + "Radius"] = { n: radii[i], css: c }));
  // A browser that doesn't know the property says nothing of it.
  const other = (/** @type {string} */ c) => !/^(round|superellipse\(1\))?$/.test(s.getPropertyValue(c.replace("border", "corner").replace("radius", "shape")));
  if (corners.some((c, i) => radii[i] && other(c))) raw.notes.push("Its corners aren't round (corner-shape); they are drawn round.");

  // The browser gives a line that isn't drawn a width of its own, so its style is asked first.
  const width = (/** @type {string} */ side) => ({ n: parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)), css: `border-${side.toLowerCase()}-width` });
  const lines = ["Top", "Right", "Bottom", "Left"].filter((side) => !/none|hidden/.test(s.getPropertyValue(`border-${side.toLowerCase()}-style`)) && width(side).n > 0);
  const shown = lines.filter((side) => seen(s.getPropertyValue(`border-${side.toLowerCase()}-color`)));
  // One that nobody sees takes its room all the same: as a line of no colour, or beside one that is seen, as padding.
  const sides = shown.length ? shown : lines;
  for (const side of lines) if (!sides.includes(side)) give(side, width(side).n, "a line nobody sees");
  if (sides.length === 4 && sides.every((side) => width(side).n === width("Top").n)) fields.strokeWeight = width("Top");
  else for (const side of sides) fields[`stroke${side}Weight`] = width(side);
  if (sides.length) {
    const colours = [...new Set(sides.map((side) => s.getPropertyValue(`border-${side.toLowerCase()}-color`)))];
    raw.strokes.push({ c: rgb(colours[0]), css: `border-${sides[0].toLowerCase()}-color` });
    if (colours.length > 1) raw.notes.push("Its sides have lines of different colours; Figma draws one.");
    if (sides.some((side) => s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "solid")) raw.notes.push("Its line isn't solid; it is drawn solid.");
  }

  if (seen(s.backgroundColor)) raw.fills.push({ c: rgb(s.backgroundColor), css: "background-color" });
  if (s.backgroundImage !== "none") raw.notes.push("It has a picture or a gradient behind it, which isn't drawn.");
  const box = el.getBoundingClientRect();
  if (s.display === "inline" && s.lineHeight !== "normal") {
    const tall = ["line-height", "padding-top", "padding-bottom", "border-top-width", "border-bottom-width"].reduce((n, p) => n + parseFloat(s.getPropertyValue(p)), 0);
    if (tall !== box.height) raw.over = (tall - box.height) / 2;
  }
  for (const [i, shadow] of s.boxShadow === "none" ? [] : s.boxShadow.split(/,(?![^(]*\))/).entries()) {
    const text = shadow.trim();
    const [, colour, x, y, blur, reach, inset] = /^([a-z-]+\([^)]*\))\s+(\S+) (\S+) (\S+) (\S+)( inset)?$/.exec(text) ?? [];
    const flat = [x, y, blur].every((v) => v === "0px");
    const spread = parseFloat(reach);
    // One of nothing, as many a stylesheet keeps in case, is no shadow.
    if (colour && (!seen(colour) || (flat && spread <= 0))) continue;
    if (!flat) {
      raw.notes.push(`It has a shadow, which isn't drawn (${text}).`);
      continue;
    }
    // One inside, and deeper than the box, is a tint over it.
    const covers = Boolean(inset) && spread >= Math.max(box.width, box.height) / 2;
    (raw.flats ??= {})[i] = { spread: { n: spread, css: "box-shadow" }, colour: { c: rgb(colour), css: "box-shadow" }, text, ...(inset ? { inset: true } : {}), ...(covers ? { covers } : {}) };
  }

  if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) && seen(s.outlineColor)) {
    raw.ring = {
      fields: { strokeWeight: { n: parseFloat(s.outlineWidth), css: "outline-width" }, offset: { n: parseFloat(s.outlineOffset), css: "outline-offset" } },
      strokes: [{ c: rgb(s.outlineColor), css: "outline-color" }],
    };
    if (raw.fields.cornerRadius) raw.ring.fields.cornerRadius = { ...raw.fields.cornerRadius };
  }
  return raw;

  /** What is measured while an element has other styles, for a moment. @template T @param {Element} e @param {Record<string, string>} styles @param {() => T} measure */
  function given(e, styles, measure) {
    const was = e.getAttribute("style");
    for (const [p, v] of Object.entries(styles)) /** @type {HTMLElement} */ (e).style.setProperty(p, v, "important");
    const found = measure();
    if (was === null) e.removeAttribute("style");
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
    if (s.display === "inline") return;
    const DIFFER = "The gaps between what it holds differ; Figma has one for all.";
    const APART = "What it holds stands away from its edges by margins of its own, which aren't drawn.";
    const flex = /flex/.test(s.display);
    const items = [...el.childNodes].flatMap(placed);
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
      const at = (/** @type {string} */ v) => (/center|space-(around|evenly)/.test(v) ? "CENTER" : /end/.test(v) ? "MAX" : "MIN");
      fields.layoutMode = { n: down ? "VERTICAL" : "HORIZONTAL", css: "display", says: "layout" };
      fields.counterAxisAlignItems = { n: s.alignItems === "baseline" ? "BASELINE" : at(s.alignItems), css: "align-items", says: "layout" };
      // Pushed to the end of the row it is in, a row in Figma fills its place and sets what it holds at the end.
      const pushed = !down && String(typed.get("margin-left")) === "auto";
      fields.primaryAxisAlignItems = { n: s.justifyContent === "space-between" ? "SPACE_BETWEEN" : pushed ? "MAX" : at(s.justifyContent), css: pushed ? "margin-left" : "justify-content", says: "layout" };
      const css = down ? "row-gap" : "column-gap";
      const n = parseFloat(s.getPropertyValue(css)) || 0;
      if (n) fields.itemSpacing = { n, css };
      if (s.flexDirection.endsWith("reverse")) return void raw.notes.push("What it holds is turned round on the page; it is drawn in the order of the code.");
      if (s.flexWrap !== "nowrap" && gaps.some((g) => g < -0.5)) return void raw.notes.push("What it holds runs over more than one line; it is drawn in one.");
      if (first) {
        const { room, differ } = margins((b, side) => b.m[side]);
        for (const [side, n] of Object.entries(room)) give(side, n, MARGIN);
        if (differ) raw.notes.push(APART);
      }
      const auto = [...el.children].some((c) => ["left", "right", "top", "bottom"].some((side) => String(c.computedStyleMap().get(`margin-${side}`)) === "auto"));
      if (s.justifyContent === "space-between" || auto || gaps.every((g) => Math.abs(g - n) < 0.1)) return;
      if (even) spaced(gaps[0]);
      else raw.notes.push(DIFFER);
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

  /**
   * The room each thing in the flow takes: words, and what stands among them, are as tall as their line. One that is moved
   * (translate, or a relative position) still takes it where it was. `m`: its margins; one that takes what is left (auto) is none.
   * @typedef {{ x: number, y: number, w: number, h: number, m: Record<string, number> }} Placed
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
    return [{ x: r.x, y: r.y - over, w: r.width, h: r.height + 2 * over, m }];
  }
}
