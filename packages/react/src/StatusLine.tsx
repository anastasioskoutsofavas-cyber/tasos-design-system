import { toneVar, type Tone } from "@tasos/tokens";
import type { CSSProperties } from "react";
import { cx } from "./cx.js";
import { Link } from "./Link.js";
import s from "./StatusLine.module.css";

/** One item of a status line: its words, its colour (the grey by default), and where it goes, if it links. */
export type StatusItem = { text: string; tone?: Tone; href?: string; external?: boolean };

export type StatusLineProps = {
  items: readonly StatusItem[];
  /** What screen readers call the list. */
  label: string;
  className?: string;
};

/**
 * The status line under Claude Code's input: items in their colours, apart by a grey dot that screen readers skip. An
 * item that links is the Link atom; an external one opens in a new tab, safely.
 */
export function StatusLine({ items, label, className }: StatusLineProps) {
  return (
    <ul className={cx(s.line, className)} data-part="status-line" aria-label={label}>
      {items.map((item) => (
        <li key={item.text} style={item.tone ? ({ "--tone": toneVar(item.tone) } as CSSProperties) : undefined}>
          {item.href === undefined ? (
            item.text
          ) : (
            <Link href={item.href} {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              {item.text}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
