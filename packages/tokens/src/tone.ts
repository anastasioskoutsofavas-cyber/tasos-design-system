import type { Tokens } from "./tokens.js";

/** A colour a part can be drawn in: one of the terminal's colours, the grey, the action colour, or the ink. */
export type Tone = keyof Tokens["ansi"] | "muted" | "action" | "ink";

/**
 * A tone as its colour's custom property, so the page's theme picks the shade: `var(--ansi-green)` is the light
 * green, or the dark one under [data-theme="dark"].
 */
export const toneVar = (tone: Tone): string =>
  tone === "muted" || tone === "action" || tone === "ink" ? `var(--color-${tone})` : `var(--ansi-${tone})`;
