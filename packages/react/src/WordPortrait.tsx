"use client";

import { onTheme } from "@tasos/behaviour";
import { DEFAULT_LABEL, gridRatio, mountPortrait, type Mounted, type Shape, type Words } from "@tasos/portrait";
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./WordPortrait.module.css";

export type WordPortraitProps = {
  /** The picture: rows of base-36 strengths, one digit a cell, "." for empty; every row the same length. */
  grid: string;
  /** The words it is drawn in, in reading order, each with its kind. */
  words: Words;
  /** The head's shape in depth, made for the grid: it turns as the solid thing it is. Without one it is guessed. */
  shape?: Shape;
  /** What a screen reader hears. */
  label: string;
  /** How strong it is at rest, 0 to 1; it comes up to full strength under the pointer. */
  light?: number;
  /** A picture of it at rest on a light page, an `<img alt="">`: shown until it draws, and all there is without JavaScript. */
  still?: ReactNode;
  /** A selector: the closest element round the portrait that matches listens for the pointer, where the portrait sits behind other content. */
  within?: string;
  /** Whether the head turns toward the pointer, and sways on a touch screen. */
  turn?: boolean;
  /** Whether words turn over by themselves now and then, some in their kind's colour: at first, and each time the pointer has moved and then rested for a second. */
  roll?: boolean;
  className?: string;
} & Omit<ComponentProps<"figure">, "children" | "className">;

/**
 * A picture drawn in words. Its letters keep their places and take their strength from the grid; the head turns toward
 * the pointer beneath them, and the words round the pointer come up in their kinds' colours. What it does by itself is
 * over within five seconds, and so are the words that roll, each time the pointer rests. With motion turned down it is
 * one still picture. It starts once the page is idle.
 */
export function WordPortrait({ grid, words, shape, label, light = 1, still, within, turn = true, roll = false, className, style, ...rest }: WordPortraitProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const portrait = useRef<Mounted>(null);
  const [drawn, setDrawn] = useState(false);
  // By what they say, not which array they are: a parent that writes them inline doesn't start the portrait again.
  const said = JSON.stringify(words);
  const shaped = JSON.stringify(shape);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const mounted = mountPortrait(c, {
      grid,
      words: JSON.parse(said) as Words,
      shape: shaped === undefined ? undefined : (JSON.parse(shaped) as Shape),
      watchTheme: onTheme,
      onFirstDraw: () => setDrawn(true),
    });
    portrait.current = mounted;
    return mounted;
  }, [grid, said, shaped]);
  // It starts later, once the page is idle, so it starts with these; after that they change the portrait that is there.
  useEffect(() => portrait.current?.set({ light, turn, roll, within }), [grid, said, shaped, light, turn, roll, within]);

  return (
    <figure
      {...rest}
      className={cx(s.portrait, className)}
      style={{ "--portrait-ratio": gridRatio(grid), ...style } as CSSProperties}
      data-part="word-portrait"
      data-drawn={drawn ? "" : undefined}
    >
      {still && (
        <div className={s.still} data-part="word-portrait-still" aria-hidden="true">
          {still}
        </div>
      )}
      <canvas ref={canvas} className={s.canvas} data-part="word-portrait-canvas" role="img" aria-label={label || DEFAULT_LABEL} />
    </figure>
  );
}
