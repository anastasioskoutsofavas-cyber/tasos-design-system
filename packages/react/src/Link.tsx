import type { ComponentProps, ElementType } from "react";
import { cx } from "./cx.js";
import s from "./Link.module.css";

export type LinkProps<C extends ElementType = "a"> = {
  /** What draws the anchor: "a" by default, or a router's link (Next's <Link>), which gets every other prop. */
  component?: C;
  className?: string;
} & Omit<ComponentProps<C>, "component" | "className">;

/**
 * A link in the colour of the text around it. Under the pointer or from the keyboard it takes the action colour and
 * drops its underline; from the keyboard it also shows the ring. It holds no state, so a server component can give it
 * a router's link.
 */
export function Link<C extends ElementType = "a">({ component, className, ...rest }: LinkProps<C>) {
  const Anchor: ElementType = component ?? "a";
  return <Anchor {...rest} className={cx(s.link, className)} data-part="link" />;
}
