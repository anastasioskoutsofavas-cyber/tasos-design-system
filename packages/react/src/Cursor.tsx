import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import s from "./Cursor.module.css";

export type CursorProps = Omit<ComponentProps<"span">, "children"> & {
  /** Blinks, unless the visitor has asked for less motion. */
  blink?: boolean;
};

/**
 * The command line's cursor: a block a character wide and a line tall, in the muted grey. A place can size and
 * colour it with --cursor-width, --cursor-height, --cursor-color and --cursor-align.
 */
export function Cursor({ blink = true, className, ...rest }: CursorProps) {
  return <span aria-hidden="true" {...rest} className={cx(s.cursor, className)} data-part="cursor" data-blink={blink ? "" : undefined} />;
}
