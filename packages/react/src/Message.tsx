import { toneVar, type Tone } from "@tasos/tokens";
import type { CSSProperties, ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Message.module.css";

export type MessageProps = {
  /** The dot's colour. Unset, the dot takes the tone set around it, or the ink. */
  tone?: Tone;
  /** A <div>, or an <li> in a list of messages. */
  as?: "div" | "li";
  className?: string;
  /** Its words: text, or paragraphs and the parts inside them. */
  children: ReactNode;
};

/**
 * ● A message, as Claude Code draws one: the dot, then its words, wrapped lines hanging under the first word. The
 * dot is drawn, not read.
 */
export function Message({ tone, as: Tag = "div", className, children }: MessageProps) {
  const style = tone === undefined ? undefined : ({ "--tone": toneVar(tone) } as CSSProperties);
  return (
    <Tag className={cx(s.message, className)} data-part="message" style={style}>
      {children}
    </Tag>
  );
}
