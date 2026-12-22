import { Show } from "@builder.io/mitosis";

export type TextFieldProps = {
  /** A <textarea>, for more than one line. */
  multiline?: boolean;
  /** n lines tall, or [a, b]: at least a lines and at most b, growing with what is typed. Unset, the content decides. */
  lines?: number | readonly number[];
  /** The kind of text a one-line field holds: each brings its own keyboard on a phone. */
  type?: "text" | "email" | "search" | "tel" | "url";
  /** What the field holds to begin with. */
  value?: string;
  /** Told of each change as it is typed. */
  onInput?: (event: Event) => void;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * A bare text field, an <input> or with `multiline` a <textarea>, with no wrapper: it fills its place, in the type around
 * it. On a touch screen it is set at 16px or more, so a phone doesn't zoom in, and drawn at its place's size
 * (--field-size, --field-line, --field-scale).
 */
export default function TdsTextField(props: TextFieldProps) {
  return (
    <Show
      when={props.multiline}
      else={
        <input
          type={props.type || "text"}
          {...props.attributes}
          class={props.className ? `tds-field ${props.className}` : "tds-field"}
          data-part="text-field"
          value={props.value}
          style={{
            "--field-min-lines": props.lines ? (typeof props.lines === "number" ? props.lines : props.lines[0]) : "inherit",
            "--field-max-lines": props.lines ? (typeof props.lines === "number" ? props.lines : props.lines[1]) : "inherit",
          }}
          onInput={(event) => props.onInput?.(event)}
        />
      }
    >
      <textarea
        {...props.attributes}
        class={props.className ? `tds-field ${props.className}` : "tds-field"}
        data-part="text-field"
        value={props.value}
        style={{
            "--field-min-lines": props.lines ? (typeof props.lines === "number" ? props.lines : props.lines[0]) : "inherit",
            "--field-max-lines": props.lines ? (typeof props.lines === "number" ? props.lines : props.lines[1]) : "inherit",
          }}
        onInput={(event) => props.onInput?.(event)}
      ></textarea>
    </Show>
  );
}
