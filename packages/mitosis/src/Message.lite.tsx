import { Show } from "@builder.io/mitosis";
import { toneVar } from "@tasos/tokens";
import type { Tone } from "@tasos/tokens";

export type MessageProps = {
  /** The dot's colour. Unset, the dot takes the tone set around it, or the ink. */
  tone?: Tone;
  /** A <div>, or an <li> in a list of messages. */
  tag?: "div" | "li";
  className?: string;
  /** Its words: text, or paragraphs and the parts inside them. */
  children?: unknown;
};

/**
 * ● A message, as Claude Code draws one: the dot, then its words, wrapped lines hanging under the first word. The dot
 * is drawn, not read.
 */
export default function TdsMessage(props: MessageProps) {
  return (
    <Show
      when={props.tag === "li"}
      else={
        <div
          class={props.className ? `tds-message ${props.className}` : "tds-message"}
          data-part="message"
          style={{ "--tone": props.tone ? toneVar(props.tone) : "inherit" }}
        >
          {props.children}
        </div>
      }
    >
      <li
        class={props.className ? `tds-message ${props.className}` : "tds-message"}
        data-part="message"
        style={{ "--tone": props.tone ? toneVar(props.tone) : "inherit" }}
      >
        {props.children}
      </li>
    </Show>
  );
}
