import { For } from "@builder.io/mitosis";
import type { DiagramFill } from "@tasos/tokens";
import TdsChip from "./Chip.lite";

/** One step of a flow: its name, its kind, read and not drawn, and who acts. */
export type FlowStep = { name: string; kind: string; fill?: DiagramFill };

export type FlowProps = {
  steps: readonly FlowStep[];
  /** The line between steps: the flow's arrow, or the dashed line of a record. */
  join?: "flow" | "logged";
  className?: string;
};

/**
 * A short flow: its steps as chips in a row, an arrow before each step after the first, so a wrapped row starts with one:
 * solid for the flow, dashed for a record.
 */
export default function TdsFlow(props: FlowProps) {
  return (
    <ol class={props.className ? `tds-flow ${props.className}` : "tds-flow"} data-part="flow" data-join={props.join || "flow"}>
      <For each={props.steps}>
        {(step, i) => (
          <li key={`${i}-${step.name}`} class="tds-flow-step" data-part="flow-step">
            <TdsChip kind={step.kind} fill={step.fill}>
              {step.name}
            </TdsChip>
          </li>
        )}
      </For>
    </ol>
  );
}
