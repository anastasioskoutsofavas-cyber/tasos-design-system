import { useDefaultProps } from "@builder.io/mitosis";

export type CursorProps = {
  /** Blinks, unless the visitor has asked for less motion. */
  blink?: boolean;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

// Written out for Vue, which takes a true-or-false prop that isn't given for false.
useDefaultProps<CursorProps>({ blink: true });

/**
 * The command line's cursor: a block a character wide and a line tall, in the muted grey. A place can size and colour it
 * with --cursor-width, --cursor-height, --cursor-color and --cursor-align.
 */
export default function TdsCursor(props: CursorProps) {
  return (
    <span
      aria-hidden="true"
      {...props.attributes}
      class={props.className ? `tds-cursor ${props.className}` : "tds-cursor"}
      data-part="cursor"
      data-blink={props.blink ? "" : undefined}
    ></span>
  );
}
