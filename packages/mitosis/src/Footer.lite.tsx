import { Show, Slot } from "@builder.io/mitosis";

export type FooterProps = {
  /** The command the last lines start with, after Claude Code's prompt, which is drawn and not read. */
  command?: string;
  /** The `command` slot is filled, instead of words. Angular can't tell whether the slot is filled: say so there. */
  slotCommand?: unknown;
  /** The command's comment, in the grey. */
  comment?: string;
  /** The `comment` slot is filled, instead of words. Angular can't tell whether the slot is filled: say so there. */
  slotComment?: unknown;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
  /** The status line. */
  children?: unknown;
};

/**
 * A page's last lines, as a Terminal's: the command, with its comment, then the status line. With no command, the footer is
 * its status line. Its links keep their own look. It keeps room under its last line for anything resting over the page's
 * end (`--footer-room`, nothing unless the caller sets it).
 */
export default function TdsFooter(props: FooterProps) {
  return (
    <footer {...props.attributes} class={props.className ? `tds-footer ${props.className}` : "tds-footer"} data-part="footer">
      <Show when={props.command || props.slotCommand}>
        <p class="tds-footer-command" data-part="footer-command">
          {props.command}
          <Slot name="command" />
          <Show when={props.comment || props.slotComment}>
            <span class="tds-footer-comment" data-part="footer-comment">
              {props.comment}
              <Slot name="comment" />
            </span>
          </Show>
        </p>
      </Show>
      <p class="tds-footer-status" data-part="footer-status">
        {props.children}
      </p>
    </footer>
  );
}
