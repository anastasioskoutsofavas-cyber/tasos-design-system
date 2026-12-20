import type { ReactNode } from "react";
import type { DiagramFill } from "@tasos/tokens";
import { cx } from "./cx.js";
import s from "./Chip.module.css";

export type ChipProps = {
  /** What it is ("Agent", "Check"): read with its name, not drawn. */
  kind: string;
  /** Who acts, drawn as its fill. */
  fill?: DiagramFill;
  className?: string;
  /** Its name. */
  children: ReactNode;
};

/**
 * A small box in a diagram with a name only: a step in a short flow, or a skill in a list. Its fill says who acts: a
 * step in white, a person in grey, the focus in the blue's line, what it makes in the main colour's letters and line.
 */
export function Chip({ kind, fill = "step", className, children }: ChipProps) {
  return (
    <span className={cx(s.chip, className)} data-part="chip" data-fill={fill}>
      <span className={s.kind} data-part="chip-kind">
        {kind}
      </span>{" "}
      {children}
    </span>
  );
}
