"use client";

import { attachFold } from "@tasos/behaviour";
import type { WorkType } from "@tasos/tokens";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./Filter.module.css";

/** One word of a filter: its value, told to the page, its label, shown, its type of work, for its colour, and how many it leaves. */
export type FilterWord = { value: string; label: string; type?: WorkType; count?: number };

export type FilterProps = {
  /** The words, a line for each kind of word, in order. */
  lines: readonly (readonly FilterWord[])[];
  /** The value of the word chosen, empty for all: the filter keeps none of its own, so the page passes it. */
  value?: string;
  /** Called with a word's value when it is pressed, and with an empty one for all: a word pressed again brings all back. */
  onChange?: (value: string) => void;
  /** The first word, which brings everything back. */
  all?: string;
  /** How many there are in all, shown after the first word. */
  count?: number;
  /** The group's name, as screen readers hear it. */
  label?: string;
  className?: string;
  /** What stands at the other end of the line, as a view switch does. */
  children?: ReactNode;
};

/**
 * Words that narrow a list, one at a time: a line for each kind of word, each word in its type's colour or the grey, the
 * one chosen underlined, with how many it leaves where the page says so (`count`). Scrolled past, they fold into one thin
 * line under whatever is fixed above, whose button brings them down again; where there is no room for the lines, that one
 * line stands from the start. The page decides what a word leaves. Put it first in the element that holds the list: the
 * folded line stays as long as that element shows.
 */
export function Filter({ lines, value = "", onChange, all = "all", count, label = "Show", className, children }: FilterProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => attachFold(root.current!), []);
  const chosen = lines.flat().find((word) => word.value === value);
  const button = (word: FilterWord) => (
    <button
      key={word.value}
      type="button"
      aria-pressed={word.value === value}
      data-value={word.value}
      data-kind={word.type}
      data-count={word.count}
      className={s.word}
      data-part="filter-word"
      onClick={() => onChange?.(word.value === value ? "" : word.value)}
    >
      {word.label}
    </button>
  );
  return (
    <div ref={root} className={cx(s.filter, className)} data-part="filter" data-narrowed={chosen ? "" : undefined}>
      <button type="button" aria-expanded={false} aria-controls={id} className={s.menu} data-part="filter-menu">
        <span className={s.sign} data-part="filter-sign" aria-hidden="true">
          ❯
        </span>
        <span className={s.hidden}>{label}: </span>
        <span data-kind={chosen?.type} data-count={chosen ? chosen.count : count} className={s.chosen} data-part="filter-chosen">
          {chosen?.label ?? all}
        </span>
      </button>
      <div role="group" aria-label={label} id={id} className={s.words} data-part="filter-words">
        <div className={s.clip}>
          <div className={s.lines}>
            {lines.map((line, i) => (
              <div key={i} className={s.line} data-part="filter-line">
                {i === 0 && button({ value: "", label: all, count })}
                {line.map(button)}
              </div>
            ))}
          </div>
        </div>
      </div>
      {children !== undefined && (
        <div className={s.end} data-part="filter-end">
          {children}
        </div>
      )}
    </div>
  );
}
