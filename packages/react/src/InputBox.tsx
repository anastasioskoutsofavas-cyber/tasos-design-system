import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./InputBox.module.css";

export type InputBoxProps = {
  /** Words drawn over the empty field in the grey, as a hint of what to type; screen readers skip them. */
  suggestion?: ReactNode;
  className?: string;
  /** The field: the system's TextField, usually. */
  children: ReactNode;
} & Omit<ComponentProps<"form">, "children" | "className">;

/**
 * ❯ Claude Code's input box: a grey rule above and below, ❯ at the start, and the field in its place. The field's
 * lines and size come from the text field's own custom properties, set on the box: --field-line, --field-size and
 * --field-scale. ❯ is drawn, not read. Every prop but the suggestion goes to the <form>.
 */
export function InputBox({ suggestion, className, children, ...form }: InputBoxProps) {
  return (
    <form {...form} className={cx(s.box, className)} data-part="input-box">
      <span className={s.place} data-part="input-box-place">
        {children}
        {suggestion === undefined ? null : (
          <span className={s.suggestion} data-part="input-box-suggestion" aria-hidden="true">
            {suggestion}
          </span>
        )}
      </span>
    </form>
  );
}
