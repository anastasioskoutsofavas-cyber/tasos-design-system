import { Show, Slot } from "@builder.io/mitosis";

export type InputBoxProps = {
  /** Words to draw over the empty field in the grey, as a hint of what to type; screen readers skip them. */
  suggestion?: string;
  /** The `suggestion` slot is filled, instead of words. Angular can't tell whether the slot is filled: say so there. */
  slotSuggestion?: unknown;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
  /** The field: the system's TextField, usually. */
  children?: unknown;
};

/**
 * ❯ Claude Code's input box: a grey rule above and below, ❯ at the start, and the field in its place. The field's lines
 * and size come from the text field's own custom properties, set on the box. ❯ is drawn, not read. Every attribute goes to
 * the <form>.
 */
export default function TdsInputBox(props: InputBoxProps) {
  return (
    <form {...props.attributes} class={props.className ? `tds-input-box ${props.className}` : "tds-input-box"} data-part="input-box">
      <span class="tds-input-box-place" data-part="input-box-place">
        {props.children}
        <Show when={props.suggestion || props.slotSuggestion}>
          <span class="tds-input-box-suggestion" data-part="input-box-suggestion" aria-hidden="true">
            {props.suggestion}
            <Slot name="suggestion" />
          </span>
        </Show>
      </span>
    </form>
  );
}
