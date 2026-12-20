// Reading the components' own stylesheets: the selectors of their style rules, and whether each weighs nothing.

/** The selectors of every style rule in a stylesheet: not @-rules' own lines, not the steps of a @keyframes. */
export function selectors(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  const open: ("keyframes" | "group" | "rule")[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") {
      const prelude = text.slice(start, i).trim();
      if (/^@(-\w+-)?keyframes\b/.test(prelude)) open.push("keyframes");
      else if (prelude.startsWith("@")) open.push("group");
      else {
        if (!open.includes("keyframes")) found.push(...splitList(prelude));
        open.push("rule");
      }
      start = i + 1;
    } else if (ch === "}") {
      open.pop();
      start = i + 1;
    } else if (ch === ";") start = i + 1;
  }
  return found;
}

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
