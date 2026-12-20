import type { ReactNode } from "react";
import { cx } from "./cx.js";
import { Lights } from "./Lights.js";
import s from "./TitleBar.module.css";

export type TitleBarProps = {
  /** The title's element: a <span>, or a heading where the title names what the window holds. */
  as?: "span" | "h2" | "h3" | "h4";
  /** What follows the title in the bar, such as a menu: drawn as it is, after the title. */
  end?: ReactNode;
  className?: string;
  /** The title. */
  children: ReactNode;
};

/**
 * A window's title bar, as macOS draws one: the three lights, then the title in the middle of the bar, in the grey.
 * The title keeps clear of the bar's ends by its room (`--title-room`, 5rem unless the caller sets it), and gives way
 * with an ellipsis when it can't fit. What follows it (`end`) sits in the bar's row after the lights.
 */
export function TitleBar({ as: Title = "span", end, className, children }: TitleBarProps) {
  return (
    <div className={cx(s.bar, className)} data-part="title-bar">
      <Lights />
      <Title className={s.title} data-part="title-bar-title">
        {children}
      </Title>
      {end}
    </div>
  );
}
