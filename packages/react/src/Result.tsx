import type { ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Result.module.css";

export type ResultProps = {
  className?: string;
  /** Its words, and the links among them. */
  children: ReactNode;
};

/** └ A result under a message, as Claude Code hangs one: the hook, then the words, in the grey. */
export function Result({ className, children }: ResultProps) {
  return (
    <p className={cx(s.result, className)} data-part="result">
      {children}
    </p>
  );
}
