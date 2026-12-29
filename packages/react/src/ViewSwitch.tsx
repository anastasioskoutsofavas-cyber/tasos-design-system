"use client";

import { cx } from "./cx.js";
import s from "./ViewSwitch.module.css";

/** One of a switch's views: its value, told to the page, and its label, shown. */
export type View = { value: string; label: string };

export type ViewSwitchProps = {
  /** The views, in order: each its value, and its name on the button. */
  views: readonly View[];
  /** The view shown: the switch keeps none of its own, so the page passes the one it shows. */
  value: string;
  /** Called with a view's value when it is clicked (or pressed with Space or Enter). */
  onChange?: (value: string) => void;
  /** The group's name, as screen readers hear it. */
  label?: string;
  className?: string;
};

/**
 * Ways to see the same things (a list, cards), as buttons in a group: the view shown is pressed, in the ink and
 * underlined; the others are in the grey. Under the pointer, a view takes the action colour. Where it sits is the
 * caller's.
 */
export function ViewSwitch({ views, value, onChange, label = "View", className }: ViewSwitchProps) {
  return (
    <div role="group" aria-label={label} className={cx(s.views, className)} data-part="view-switch">
      {views.map((view) => (
        <button
          key={view.value}
          type="button"
          aria-pressed={view.value === value}
          data-view={view.value}
          className={s.view}
          data-part="view-switch-view"
          onClick={() => onChange?.(view.value)}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}
