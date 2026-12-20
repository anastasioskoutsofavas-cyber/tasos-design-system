import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import s from "./Lights.module.css";

export type LightsProps = Omit<ComponentProps<"span">, "children">;

/**
 * A window's three lights, outlined in the muted grey: they close nothing, so screen readers skip them. A window
 * whose lights do something draws buttons instead.
 */
export function Lights({ className, ...rest }: LightsProps) {
  return (
    <span aria-hidden="true" {...rest} className={cx(s.lights, className)} data-part="lights">
      <i />
      <i />
      <i />
    </span>
  );
}
