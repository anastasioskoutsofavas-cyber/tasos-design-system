import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import s from "./Key.module.css";

export type KeyProps = ComponentProps<"kbd">;

/** A key, named in the text as a terminal names it, in the text's own type: the element gives it its meaning. */
export function Key({ className, ...rest }: KeyProps) {
  return <kbd {...rest} className={cx(s.key, className)} data-part="key" />;
}
