import type { ComponentProps, CSSProperties } from "react";
import { cx } from "./cx.js";
import s from "./TextField.module.css";

type Own = {
  /** n lines tall, or [a, b]: at least a lines and at most b, growing with what is typed. Unset, the content decides. */
  lines?: number | readonly [number, number];
  className?: string;
};

/** The kinds of text a one-line field can hold: each brings its own keyboard on a phone. */
export type TextFieldKind = "text" | "email" | "search" | "tel" | "url";

export type TextFieldProps =
  | (Own & { multiline: true } & Omit<ComponentProps<"textarea">, "className">)
  | (Own & { multiline?: false; type?: TextFieldKind } & Omit<ComponentProps<"input">, "className" | "type">);

/** The `lines` prop as the field's own custom properties, after the caller's style. */
function linesStyle(lines: Own["lines"], style: CSSProperties | undefined): CSSProperties | undefined {
  if (lines === undefined) return style;
  const [min, max] = typeof lines === "number" ? [lines, lines] : lines;
  return { ...style, "--field-min-lines": min, "--field-max-lines": max } as CSSProperties;
}

/**
 * A bare text field, an <input type="text"> or with `multiline` a <textarea>, with no wrapper: it fills its place,
 * in the type around it. On a touch screen it is set at 16px or more, so a phone doesn't zoom in, and drawn at its
 * place's size (--field-size, --field-line, --field-scale).
 */
export function TextField(props: TextFieldProps) {
  const { lines, className, style, multiline, ...rest } = props;
  const own = { className: cx(s.field, className), "data-part": "text-field", style: linesStyle(lines, style) };
  return multiline ? (
    <textarea {...(rest as ComponentProps<"textarea">)} {...own} />
  ) : (
    <input type="text" {...(rest as ComponentProps<"input">)} {...own} />
  );
}
