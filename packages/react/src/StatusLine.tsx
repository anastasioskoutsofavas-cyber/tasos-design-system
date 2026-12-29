"use client";

import { toneVar, type Tone } from "@tasos/tokens";
import type { CSSProperties, MouseEvent } from "react";
import { cx } from "./cx.js";
import { Link } from "./Link.js";
import s from "./StatusLine.module.css";

/**
 * One item of a status line: its words, its colour (the grey by default), and where it goes, if it links, or what it
 * does, if it acts: `action` names it, and the line tells `onAction`.
 */
export type StatusItem = { text: string; tone?: Tone; href?: string; external?: boolean; action?: string };

export type StatusLineProps = {
  /** The items, in order: words, a link (`href`), or something to press (`action`), each in its tone. */
  items: readonly StatusItem[];
  /** What screen readers call the list. */
  label: string;
  /** Told the name of an item's action when the item is clicked, or pressed from the keyboard. */
  onAction?: (action: string, event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
};

/**
 * The status line under Claude Code's input: items in their colours, apart by a grey dot that screen readers skip. An
 * item that links is the Link atom; an external one opens in a new tab, safely. An item that acts is the Link atom
 * drawn as a button, with its action's name in `data-action`.
 */
export function StatusLine({ items, label, onAction, className }: StatusLineProps) {
  return (
    <ul className={cx(s.line, className)} data-part="status-line" aria-label={label}>
      {items.map((item) => (
        <li key={item.text} style={item.tone ? ({ "--tone": toneVar(item.tone) } as CSSProperties) : undefined}>
          {item.action !== undefined ? (
            <Link
              component="button"
              type="button"
              data-action={item.action}
              onClick={(e: MouseEvent<HTMLButtonElement>) => onAction?.(item.action!, e)}
            >
              {item.text}
            </Link>
          ) : item.href === undefined ? (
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
