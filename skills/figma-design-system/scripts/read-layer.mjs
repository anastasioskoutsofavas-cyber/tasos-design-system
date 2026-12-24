// Runs in the page: what one element looks like, in Figma's words. It is sent there whole, so it uses nothing outside
// itself. Numbers are the browser's own, colours are as it writes them, and each value names the CSS property it is.

/**
 * @typedef {{ n: number | string, css: string, says?: string }} RawValue
 * @typedef {{ c: string, css: string }} RawColour
 * @typedef {{
 *   fields: Record<string, RawValue>, fills: RawColour[], strokes: RawColour[], notes: string[], path?: string,
 *   ring?: { fields: Record<string, RawValue>, strokes: RawColour[] },
 * }} Raw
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

  if (kind === "text") {
    fields.fontFamily = { n: s.fontFamily, css: "font-family" };
    fields.fontSize = { n: parseFloat(s.fontSize), css: "font-size" };
    fields.lineHeight = s.lineHeight === "normal" ? { n: "AUTO", css: "line-height" } : { n: parseFloat(s.lineHeight), css: "line-height" };
    fields.fontWeight = { n: Number(s.fontWeight), css: "font-weight" };
    if (s.letterSpacing !== "normal") fields.letterSpacing = { n: parseFloat(s.letterSpacing), css: "letter-spacing" };
    const line = s.textDecorationLine;
    if (line === "underline" || line === "line-through") {
      fields.textDecoration = { n: line === "underline" ? "UNDERLINE" : "STRIKETHROUGH", css: "text-decoration-line" };
      if (s.textUnderlineOffset.endsWith("px")) fields.textDecorationOffset = { n: parseFloat(s.textUnderlineOffset), css: "text-underline-offset" };
    }
    if (s.textOverflow === "ellipsis") fields.textTruncation = { n: "ENDING", css: "text-overflow" };
    raw.fills.push({ c: rgb(s.color), css: "color" });
    return raw;
  }

  // A size is a layer's own only when its CSS sets it; otherwise its content, or its place, makes it.
  for (const [field, css] of /** @type {const} */ ([["width", "width"], ["height", "height"], ["minWidth", "min-width"], ["minHeight", "min-height"], ["maxWidth", "max-width"], ["maxHeight", "max-height"]])) {
    const v = String(typed.get(css));
    if (/^[\d.]+px$/.test(v)) {
      if (parseFloat(v) || field === "width" || field === "height") fields[field] = { n: parseFloat(v), css };
    } else if (field === "maxWidth" && v !== "none" && el instanceof HTMLElement) {
      // A share of its place: what it comes to where it is drawn.
      const was = el.getAttribute("style");
      el.style.setProperty("max-width", "none", "important");
      el.style.setProperty("width", v, "important");
      fields[field] = { n: parseFloat(s.width), css, says: "worked out where it is drawn" };
      if (was === null) el.removeAttribute("style");
      else el.setAttribute("style", was);
    }
  }
  if (kind === "frame" && s.overflowX !== "visible") fields.overflow = { n: "HIDDEN", css: "overflow-x" };
  if (s.opacity !== "1") fields.opacity = { n: Number(s.opacity), css: "opacity" };

  if (kind === "shape") {
    const svg = /** @type {SVGSVGElement} */ (el);
    const box = svg.viewBox?.baseVal;
    if (seen(s.fill)) raw.fills.push({ c: rgb(s.fill), css: "fill" });
    if (seen(s.stroke)) {
      raw.strokes.push({ c: rgb(s.stroke), css: "stroke" });
      const shown = parseFloat(s.width);
      const by = box?.width && shown ? shown / box.width : 1;
      fields.strokeWeight = { n: parseFloat(s.strokeWidth) * by, css: "stroke-width", ...(by === 1 ? {} : { says: `in a drawing ${box.width} wide, shown at ${shown}` }) };
    }
    const copy = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
    for (const e of [copy, ...copy.querySelectorAll("*")]) {
      for (const a of [...e.attributes]) if (/^(class|style|id|role|focusable|aria-.*|data-.*)$/.test(a.name)) e.removeAttribute(a.name);
    }
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(parseFloat(s.width)));
    copy.setAttribute("height", String(parseFloat(s.height)));
    if (s.strokeLinejoin !== "miter") copy.setAttribute("stroke-linejoin", s.strokeLinejoin);
    if (s.strokeLinecap !== "butt") copy.setAttribute("stroke-linecap", s.strokeLinecap);
    raw.path = copy.outerHTML;
    return raw;
  }

  for (const side of ["Left", "Right", "Top", "Bottom"]) {
    const css = `padding-${side.toLowerCase()}`;
    const n = parseFloat(s.getPropertyValue(css));
    if (n) fields[`padding${side}`] = { n, css };
  }
  if (/flex/.test(s.display)) {
    const down = s.flexDirection.startsWith("column");
    const at = (/** @type {string} */ v) => (/center/.test(v) ? "CENTER" : /end/.test(v) ? "MAX" : "MIN");
    fields.layoutMode = { n: down ? "VERTICAL" : "HORIZONTAL", css: "display", says: "layout" };
    fields.counterAxisAlignItems = { n: s.alignItems === "baseline" ? "BASELINE" : at(s.alignItems), css: "align-items", says: "layout" };
    // Pushed to the end of the row it is in, a row in Figma fills its place and sets what it holds at the end.
    const pushed = !down && String(typed.get("margin-left")) === "auto";
    fields.primaryAxisAlignItems = { n: s.justifyContent === "space-between" ? "SPACE_BETWEEN" : pushed ? "MAX" : at(s.justifyContent), css: pushed ? "margin-left" : "justify-content", says: "layout" };
    const css = down ? "row-gap" : "column-gap";
    const n = parseFloat(s.getPropertyValue(css));
    if (n) fields.itemSpacing = { n, css };
  }

  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"].map((c) => `border-${c}-radius`);
  const round = (/** @type {string} */ v) => (v.includes("%") ? (parseFloat(v) >= 50 ? 9999 : (parseFloat(v) / 100) * el.getBoundingClientRect().width) : parseFloat(v));
  const radii = corners.map((c) => round(s.getPropertyValue(c)));
  if (radii.every((r) => r === radii[0])) {
    if (radii[0]) fields.cornerRadius = { n: radii[0], css: corners[0] };
  } else corners.forEach((c, i) => void (fields[["topLeft", "topRight", "bottomLeft", "bottomRight"][i] + "Radius"] = { n: radii[i], css: c }));

  // The browser gives a line that isn't drawn a width of its own, so its style is asked first.
  const sides = ["Top", "Right", "Bottom", "Left"].filter((side) => {
    const [style, colour] = ["style", "color"].map((p) => s.getPropertyValue(`border-${side.toLowerCase()}-${p}`));
    return style !== "none" && style !== "hidden" && seen(colour);
  });
  const width = (/** @type {string} */ side) => ({ n: parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)), css: `border-${side.toLowerCase()}-width` });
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
  for (const shadow of s.boxShadow === "none" ? [] : s.boxShadow.split(/,(?![^(]*\))/)) {
    const m = /^\s*([a-z-]+\([^)]*\))\s+(\S+) (\S+) (\S+) (\S+)( inset)?\s*$/.exec(shadow);
    const box = el.getBoundingClientRect();
    // A flat inner shadow deeper than the box is a tint over it: a second fill.
    if (m?.[6] && [m[2], m[3], m[4]].every((v) => v === "0px") && parseFloat(m[5]) >= Math.max(box.width, box.height) / 2) {
      if (seen(m[1])) raw.fills.push({ c: rgb(m[1]), css: "box-shadow" });
    } else raw.notes.push(`It has a shadow, which isn't drawn (${shadow.trim()}).`);
  }

  if (s.outlineStyle !== "none" && seen(s.outlineColor)) {
    raw.ring = {
      fields: { strokeWeight: { n: parseFloat(s.outlineWidth), css: "outline-width" }, offset: { n: parseFloat(s.outlineOffset), css: "outline-offset" } },
      strokes: [{ c: rgb(s.outlineColor), css: "outline-color" }],
    };
    if (raw.fields.cornerRadius) raw.ring.fields.cornerRadius = { ...raw.fields.cornerRadius };
  }
  return raw;
}
