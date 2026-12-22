import { tokens } from "@tasos/tokens";

export type GlyphProps = {
  /** A message, a status, the prompt, a result, done, failed. */
  kind: keyof typeof tokens.claude.glyph;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * One of the terminal's glyphs, in the colour of the text around it. It is drawn, not read: hidden from screen readers,
 * and left out of copied text.
 */
export default function TdsGlyph(props: GlyphProps) {
  return (
    <span
      aria-hidden="true"
      {...props.attributes}
      class={props.className ? `tds-glyph ${props.className}` : "tds-glyph"}
      data-part="glyph"
      data-kind={props.kind}
    >
      {tokens.claude.glyph[props.kind]}
    </span>
  );
}
