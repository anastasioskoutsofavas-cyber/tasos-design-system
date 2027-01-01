// Reading the components' own stylesheets: their style rules, what each sets, and what each selector weighs.

/** A style rule: its selectors, and the names of the properties it sets. */
export type Rule = { selectors: string[]; properties: string[] };

/** Every style rule in a stylesheet, @media's too: not @-rules' own lines, not the steps of a @keyframes. */
export function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Rule[] = [];
  const open: ("keyframes" | "group" | "step" | Rule)[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") {
      const prelude = text.slice(start, i).trim();
      if (/^@(-\w+-)?keyframes\b/.test(prelude)) open.push("keyframes");
      else if (prelude.startsWith("@")) open.push("group");
      else if (open.includes("keyframes")) open.push("step");
      else {
        const rule: Rule = { selectors: splitList(prelude), properties: [] };
        found.push(rule);
        open.push(rule);
      }
      start = i + 1;
    } else if (ch === ";" || ch === "}") {
      const rule = open.at(-1);
      const declaration = text.slice(start, i);
      if (typeof rule === "object" && declaration.includes(":")) {
        rule.properties.push(declaration.slice(0, declaration.indexOf(":")).trim().toLowerCase());
      }
      if (ch === "}") open.pop();
      start = i + 1;
    }
  }
  return found;
}

/** The selectors of every style rule in a stylesheet. */
export const selectors = (css: string): string[] => rules(css).flatMap((r) => r.selectors);

/** A selector list's selectors, split at its own commas (not those inside a function's brackets). */
function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
    else if (list[i] === "," && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts;
}

/**
 * Whether the whole selector is one :where(…), so it weighs nothing and any caller's class beats it. One
 * pseudo-element may follow straight after (:where(.a)::before): it adds no more than a caller's own ::before rule.
 */
export function weightless(selector: string): boolean {
  if (!selector.startsWith(":where(")) return false;
  let depth = 0;
  for (let i = ":where".length; i < selector.length; i++) {
    if (selector[i] === "(") depth++;
    else if (selector[i] === ")" && --depth === 0) return /^(::[a-z-]+)?$/.test(selector.slice(i + 1));
  }
  return false;
}

/**
 * Whether the selector is one :where(…) with :visited after it and nothing else: a visited link's own rule, which
 * weighs a class, as :visited can't go inside the :where() for Safari to match it.
 */
export function onlyItsVisit(selector: string): boolean {
  return selector.endsWith(":visited") && weightless(selector.slice(0, -":visited".length));
}

/** Whether :visited sits inside a functional pseudo-class's brackets (:where(), :is(), :not(), :has()…). */
export function visitedInside(selector: string): boolean {
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] === "(") depth++;
    else if (selector[i] === ")") depth--;
    else if (depth > 0 && selector.startsWith(":visited", i)) return true;
  }
  return false;
}

/** The CSS in an Astro component's <style> elements. */
export function astroStyles(source: string): string {
  return [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
}

/** What makes a layout rule weigh two element names: a negation holding two, which matches every element. */
export const LAYOUT_WEIGHT = ":not(tds-layout tds-layout)";

/**
 * Whether the selector weighs two element names: a weightless one (one :where(…), nothing after it) followed by
 * LAYOUT_WEIGHT, then at most one pseudo-element.
 */
export function weighsTwoElements(selector: string): boolean {
  const pseudo = /::[a-z-]+$/.exec(selector);
  const head = pseudo ? selector.slice(0, pseudo.index) : selector;
  if (!head.endsWith(LAYOUT_WEIGHT)) return false;
  const rest = head.slice(0, -LAYOUT_WEIGHT.length);
  return weightless(rest) && rest.endsWith(")");
}

/**
 * Layout: whatever can move a box or change its size, the text's face and size included. Each property the parts set
 * is named here or in LOOKS; the borders are read by their names (see kind).
 */
const LAYOUT = new Set([
  "align-items",
  "align-self",
  "aspect-ratio",
  "bottom",
  "box-sizing",
  "column-gap",
  "container",
  "container-type",
  "content",
  "display",
  "field-sizing",
  "flex",
  "flex-direction",
  "flex-wrap",
  "float",
  "font",
  "font-family",
  "font-size",
  "font-weight",
  "gap",
  "grid-area",
  "grid-auto-rows",
  "grid-template-columns",
  "grid-template-rows",
  "height",
  "inset",
  "inset-block",
  "inset-inline",
  "inset-inline-start",
  "justify-content",
  "justify-items",
  "justify-self",
  "left",
  "letter-spacing",
  "line-height",
  "list-style",
  "margin",
  "margin-block",
  "margin-block-end",
  "margin-block-start",
  "margin-inline",
  "margin-inline-end",
  "margin-inline-start",
  "margin-left",
  "margin-top",
  "max-height",
  "max-width",
  "min-height",
  "min-width",
  "overflow",
  "overflow-wrap",
  "overflow-y",
  "overscroll-behavior",
  "padding",
  "padding-block",
  "padding-block-start",
  "padding-inline",
  "padding-inline-start",
  "padding-inline-end",
  "padding-top",
  "place-items",
  "position",
  "resize",
  "right",
  "scrollbar-width",
  "text-align",
  "text-transform",
  "text-wrap-mode",
  "top",
  "vertical-align",
  "white-space",
  "width",
]);

/** Looks: whatever is only painted, and how the pointer and keyboard meet a part. */
const LOOKS = new Set([
  "animation",
  "appearance",
  "backdrop-filter",
  "background",
  "background-clip",
  "background-position",
  "box-shadow",
  "caret-color",
  "clip-path",
  "color",
  "counter-increment",
  "counter-reset",
  "cursor",
  "fill",
  "filter",
  "forced-color-adjust",
  "isolation",
  "mix-blend-mode",
  "print-color-adjust",
  "opacity",
  "outline",
  "outline-offset",
  "pointer-events",
  "rotate",
  "shape-rendering",
  "stroke",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "stroke-width",
  "text-decoration-color",
  "text-decoration-line",
  "text-decoration-skip-ink",
  "text-decoration-thickness",
  "text-overflow",
  "text-underline-offset",
  "touch-action",
  "transform",
  "transform-origin",
  "transition",
  "translate",
  "user-select",
  "visibility",
  "-webkit-backdrop-filter",
  "-webkit-background-clip",
  "-webkit-user-select",
  "z-index",
]);

/** A border property by its name: the shorthand of a side (or none) and, after it, which of the three it sets. */
const BORDER = /^border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-(width|style|color))?$/;

/**
 * Whether a property is layout or a look; "mixed" for a border shorthand, which sets a width and a colour and is
 * written as its longhands; undefined for one not yet named in either list. Custom properties are looks.
 */
export function kind(property: string): "layout" | "look" | "mixed" | undefined {
  if (property.startsWith("--") || property.endsWith("-radius")) return "look";
  const border = BORDER.exec(property);
  if (border) return border[6] === undefined ? "mixed" : border[6] === "color" ? "look" : "layout";
  if (LAYOUT.has(property)) return "layout";
  if (LOOKS.has(property)) return "look";
  return undefined;
}
