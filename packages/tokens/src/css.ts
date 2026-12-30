import type { TokensShape } from "./tokens.js";
import { tokens as defaults } from "./tokens.js";

const px = (n: number) => `${n}px`;

/**
 * Renders tokens as CSS custom properties: base values on :root, wider steps in min-width media queries, the dark
 * theme's colours under `:root[data-theme="dark"]`, and the light face again in print.
 */
export function tokensToCss(t: TokensShape = defaults): string {
  const base: string[] = [];
  for (const [k, v] of Object.entries(t.color)) base.push(`--color-${k}:${v};`);
  for (const [k, v] of Object.entries(t.weight)) base.push(`--weight-${k}:${v};`);
  for (const [k, v] of Object.entries(t.space)) base.push(`--space-${k}:${v};`);
  for (const [k, v] of Object.entries(t.radius)) base.push(`--radius-${k}:${v};`);
  base.push(`--type-body-size:${px(t.type.body.size)};--type-body-line:${px(t.type.body.line)};`);
  // A phone zooms the page into a field set under 16px: on a touch screen the page's fields are set at 16px and drawn
  // at this scale, the page's own size.
  base.push(`--field-scale:${Math.min(1, t.type.body.size / 16)};`);
  base.push(`--font-mono:${t.font.mono};`);
  // A two-word name is written in kebab-case: labelSize is --diagram-label-size.
  for (const [k, v] of Object.entries(t.diagram)) {
    const name = k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    base.push(`--diagram-${name}:${typeof v === "number" ? px(v) : v};`);
  }
  base.push(`--window-close:${t.window.close};--window-minimise:${t.window.minimise};--window-zoom:${t.window.zoom};`);
  for (const [k, c] of Object.entries(t.ansi)) base.push(`--ansi-${k}:${c.light};--ansi-${k}-on-dark:${c.dark};`);
  for (const [k, name] of Object.entries(t.kind)) {
    base.push(`--kind-${k}:${t.ansi[name].light};--kind-${k}-on-dark:${t.ansi[name].dark};`);
  }
  for (const [k, g] of Object.entries(t.claude.glyph)) base.push(`--glyph-${k}:"${g}";`);
  base.push(`--claude-indent:${t.claude.indent};`);
  base.push(`--action-on-dark:${t.dark.action};`);
  const tm = t.terminal;
  base.push(`--term-inset:${px(tm.phone.inset)};--term-radius:${px(tm.phone.radius)};--term-border:${px(tm.phone.border)};`);
  base.push(`--term-bar:${px(tm.bar)};--term-light:${px(tm.light)};--term-light-gap:${px(tm.lightGap)};`);
  base.push(`--term-title-size:${px(tm.title.size)};--term-title-line:${px(tm.title.line)};`);
  base.push(`--term-cursor-width:${tm.cursor.width};--term-cursor-height:${tm.cursor.height};--term-blink:${tm.cursor.blink};`);
  base.push(`--term-prompt:"${tm.prompt}";--hero-max:${px(t.hero.max)};`);
  const w = tm.window;
  base.push(
    `--win-size:${px(w.size)};--win-line:${px(w.line)};--win-pad-x:${px(w.padX)};--win-pad-y:${px(w.padY)};`,
    `--win-bar:${px(w.bar)};--win-radius:${px(w.radius)};--win-inset:${px(w.inset)};--win-fold:${w.fold}ms;--win-font:${w.font};--win-title-font:${w.titleFont};`,
    // A phone zooms the page into any field set under 16px: on a touch screen the window's field is set at 16px and
    // drawn at this scale, the window's own size.
    `--win-field-scale:${Math.min(1, w.size / 16)};`,
  );
  base.push(`--focus-width:${t.focus.width};--focus-offset:${t.focus.offset};--focus-color:${t.focus.color};--focus-color-on-blue:${t.focus.colorOnBlue};`);
  for (const [k, v] of Object.entries(t.motion)) base.push(`--motion-${k}:${typeof v === "number" ? `${v}ms` : v};`);

  const steps = new Map<number, string[]>();
  const at = (w: number) => {
    if (w === 0) return base;
    if (!steps.has(w)) steps.set(w, []);
    return steps.get(w)!;
  };
  for (const s of t.type.display) {
    at(s.minWidth).push(`--type-display-size:${px(s.size)};--type-display-line:${px(s.line)};`);
  }
  at(t.terminal.wideFrom).push(
    `--term-inset:${px(t.terminal.wide.inset)};--term-radius:${px(t.terminal.wide.radius)};--term-border:${px(t.terminal.wide.border)};`,
  );
  for (const g of t.gutter) {
    at(g.minWidth).push(`--gutter-start:${px(g.start)};--gutter-end:${px(g.end)};`);
  }
  for (const c of t.cards) at(c.minWidth).push(`--cards-columns:${c.columns};`);

  const media = [...steps.entries()]
    .sort(([a], [b]) => a - b)
    .map(([w, decls]) => `@media (min-width:${w}px){:root{${decls.join("")}}}`);
  // Dark mode: the same names, darker surfaces and lighter letters; the project types take their dark shades.
  const dark = [
    ...Object.entries(t.dark).map(([k, v]) => `--color-${k}:${v};`),
    ...Object.entries(t.ansi).map(([k, c]) => `--ansi-${k}:${c.dark};`),
    ...Object.entries(t.kind).map(([k, name]) => `--kind-${k}:${t.ansi[name].dark};`),
    `--focus-color:${t.dark.ink};`,
  ].join("");
  // On paper, whatever the screen wears: printed, the dark mode takes the light face again, as paper is white.
  const paper = [
    ...Object.keys(t.dark).map((k) => `--color-${k}:${t.color[k as keyof typeof t.color]};`),
    ...Object.entries(t.ansi).map(([k, c]) => `--ansi-${k}:${c.light};`),
    ...Object.entries(t.kind).map(([k, name]) => `--kind-${k}:${t.ansi[name].light};`),
    `--focus-color:${t.focus.color};`,
  ].join("");
  // Light until the visitor turns dark mode on (data-theme="dark" on <html>): never the system's setting.
  // With reduced motion on, what moves takes no time: it still happens, at once. A fade and the time to read stay.
  const still = `@media (prefers-reduced-motion:reduce){:root{--motion-page:0ms;--motion-kick:0ms;--motion-rest:0ms;}}`;
  return `:root{color-scheme:light;${base.join("")}}${media.join("")}${still}:root[data-theme="dark"]{color-scheme:dark;${dark}}@media print{:root[data-theme="dark"]{color-scheme:light;${paper}}}`;
}

/**
 * The project-type colour code, the same everywhere: a type's word in its colour, and --kind, the colour of whatever
 * carries a project (its first type). A custom property is worked out where it is set, so a surface with its own
 * dark shades, nested inside one, has to work --kind out again: `nested` lists the selectors of such surfaces.
 */
export function kindRules(t: TokensShape = defaults, nested: readonly string[] = []): string {
  return Object.keys(t.kind)
    .map((k) => {
      const carriers = [`[data-kind="${k}"]`, ...nested.map((s) => `[data-kind="${k}"] ${s}`)].join(",");
      return `[data-type="${k}"]{color:var(--kind-${k});}${carriers}{--kind:var(--kind-${k});}`;
    })
    .join("");
}

/** The stylesheet the package ships as tokens.css: the custom properties, then the project-type rules. */
export function cssFile(t: TokensShape = defaults): string {
  return tokensToCss(t) + kindRules(t);
}

/** The tokens as the package ships them in tokens.json. */
export function jsonFile(t: TokensShape = defaults): string {
  return JSON.stringify(t, null, 2) + "\n";
}
