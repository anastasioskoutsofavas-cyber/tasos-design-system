import type { DiagramFill } from "@tasos/tokens";
import { Chip } from "./Chip.js";
import { cx } from "./cx.js";
import s from "./Flow.module.css";

/** One step of a flow: its name, its kind, read and not drawn, and who acts. */
export type FlowStep = { name: string; kind: string; fill?: DiagramFill };

export type FlowProps = {
  /** The steps, in order: each its name, its kind, which is read and not drawn, and a fill that says who acts. */
  steps: readonly FlowStep[];
  /** The line between steps: the flow's arrow, or the dashed line of a record. */
  join?: "flow" | "logged";
  className?: string;
};

/** A short flow: its steps as chips in a row, an arrow before each step after the first, so a wrapped row starts with one. */
export function Flow({ steps, join = "flow", className }: FlowProps) {
  return (
    <ol className={cx(s.flow, className)} data-part="flow" data-join={join}>
      {steps.map((step, i) => (
        <li key={`${i}-${step.name}`} className={s.step} data-part="flow-step">
          <Chip kind={step.kind} fill={step.fill}>
            {step.name}
          </Chip>
        </li>
      ))}
    </ol>
  );
}
