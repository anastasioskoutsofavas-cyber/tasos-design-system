import type { DiagramFill } from "@tasos/tokens";

export type ChipProps = {
  /** What it is: read with its name, not drawn. */
  kind: string;
  /** Who acts, drawn as its fill. */
  fill?: DiagramFill;
  className?: string;
  /** Its name. */
  children?: unknown;
};

/**
 * A small box in a diagram with a name only: a step in a short flow, or a skill in a list. Its fill says who acts: a step
 * in white, a person in grey, the focus in the blue's line, what it makes in the main colour's letters and line. Its kind
 * ("Agent", "Check") is read with its name, not drawn.
 */
export default function TdsChip(props: ChipProps) {
  return (
    <span class={props.className ? `tds-chip ${props.className}` : "tds-chip"} data-part="chip" data-fill={props.fill || "step"}>
      <span class="tds-chip-kind" data-part="chip-kind">
        {props.kind}
      </span>{" " + ""}
      {props.children}
    </span>
  );
}
