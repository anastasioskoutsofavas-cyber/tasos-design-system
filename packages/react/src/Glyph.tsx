import { tokens } from "@tasos/tokens";
import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import s from "./Glyph.module.css";

/** The terminal's glyphs, as Claude Code draws them: a message, a status, the prompt, a result, done, failed. */
export type GlyphKind = keyof typeof tokens.claude.glyph;

export type GlyphProps = Omit<ComponentProps<"span">, "children"> & { kind: GlyphKind };

/**
 * One of the terminal's glyphs, in the colour of the text around it. It is drawn, not read: hidden from screen
 * readers, and left out of copied text.
 */
export function Glyph({ kind, className, ...rest }: GlyphProps) {
  return (
    <span aria-hidden="true" {...rest} className={cx(s.glyph, className)} data-part="glyph" data-kind={kind}>
      {tokens.claude.glyph[kind]}
    </span>
  );
}
