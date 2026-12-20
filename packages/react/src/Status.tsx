"use client";

import { startSpinner } from "@tasos/behaviour";
import { tokens, toneVar, type Tone } from "@tasos/tokens";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Status.module.css";

const STAR = tokens.claude.glyph.status;
const { frames, interval } = tokens.claude.spinner;

export type StatusProps = {
  /** Whether the star spins and a light sweeps across the word, as Claude Code's does while it works. */
  spin?: boolean;
  /** The star's and the word's colour; the action colour by default. */
  tone?: Tone;
  /** A note after the word, in the grey and in brackets: what to press, how long. */
  note?: ReactNode;
  className?: string;
  /** The word: what is happening. */
  children: ReactNode;
};

/**
 * ✶ A status, as Claude Code draws one: the star and its word in a colour, a note after it in the grey. Spinning, the
 * star turns and a light sweeps across the word; under reduced motion both hold still. The star is drawn, not read.
 */
export function Status({ spin = false, tone, note, className, children }: StatusProps) {
  const [frame, setFrame] = useState<string>(STAR);
  useEffect(() => {
    if (!spin) return;
    const stop = startSpinner({ frames, interval, from: STAR, onFrame: setFrame });
    return () => {
      stop();
      setFrame(STAR);
    };
  }, [spin]);
  const style = tone === undefined ? undefined : ({ "--tone": toneVar(tone) } as CSSProperties);
  return (
    <p className={cx(s.status, className)} data-part="status" data-spin={spin ? "" : undefined} style={style}>
      <span className={s.glyph} data-part="status-glyph" aria-hidden="true">
        {frame}
      </span>
      <span className={s.word} data-part="status-word">
        {children}
      </span>
      {note === undefined || note === null || typeof note === "boolean" ? null : (
        <span className={s.note} data-part="status-note">
          {" "}({note})
        </span>
      )}
    </p>
  );
}
