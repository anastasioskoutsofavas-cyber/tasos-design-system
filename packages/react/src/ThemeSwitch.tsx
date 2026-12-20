"use client";

import { isDark, onTheme, setDark } from "@tasos/behaviour";
import { useSyncExternalStore, type ComponentProps } from "react";
import { cx } from "./cx.js";
import s from "./ThemeSwitch.module.css";

export type ThemeSwitchProps = Omit<ComponentProps<"button">, "children" | "type" | "role" | "aria-checked" | "onClick"> & {
  /** What a screen reader calls the switch. */
  label?: string;
};

/**
 * Dark mode's switch: a moon, outlined while the page is light and filled while it is dark. Its look follows the
 * page's `data-theme` in CSS, so it is right from the first paint; its state for assistive tech (aria-checked)
 * follows once the page has run.
 */
export function ThemeSwitch({ label = "Dark mode", className, ...rest }: ThemeSwitchProps) {
  const dark = useSyncExternalStore(onTheme, isDark, () => false);
  return (
    <button
      {...rest}
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      className={cx(s.switch, className)}
      data-part="theme-switch"
      onClick={() => setDark(!dark)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6Z" />
      </svg>
    </button>
  );
}
