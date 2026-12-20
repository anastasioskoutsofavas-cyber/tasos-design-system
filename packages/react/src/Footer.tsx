import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Footer.module.css";

export type FooterProps = {
  /** The command the page's last lines start with, after Claude Code's prompt, as a site's code is cloned. */
  command?: ReactNode;
  /** A comment after the command, in the grey. */
  comment?: ReactNode;
  className?: string;
  /** The status line: words and links, in the grey. */
  children: ReactNode;
} & Omit<ComponentProps<"footer">, "children" | "className">;

/** Whether a slot holds something: null, a boolean or "" is nothing, as `repo && <>…</>` gives when there is none. */
const holds = (slot: ReactNode) => slot !== undefined && slot !== null && typeof slot !== "boolean" && slot !== "";

/**
 * A page's last lines, as a Terminal's: the command, after Claude Code's prompt (drawn and not read), with its comment
 * in the grey, then the status line. With no command, the footer is its status line. Its links keep their own look. It
 * keeps room under its last line for anything resting over the page's end (`--footer-room`, nothing unless the
 * caller sets it).
 */
export function Footer({ command, comment, className, children, ...rest }: FooterProps) {
  return (
    <footer {...rest} className={cx(s.footer, className)} data-part="footer">
      {holds(command) && (
        <p className={s.command} data-part="footer-command">
          {command}
          {holds(comment) && (
            <span className={s.comment} data-part="footer-comment">
              {comment}
            </span>
          )}
        </p>
      )}
      <p className={s.status} data-part="footer-status">
        {children}
      </p>
    </footer>
  );
}
