"use client";

import { attachChoice, letter, type ChoiceListeners } from "@tasos/behaviour";
import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./QuestionPicker.module.css";
import { TextField } from "./TextField.js";

export type QuestionOption = { value: string; label: string };

export type QuestionPickerProps = {
  /** The radios' name: what a form sends the answer as. */
  name: string;
  /** The question. */
  question: ReactNode;
  /** The options, in order: each what a form sends, and what is read. */
  options: readonly QuestionOption[];
  /**
   * A last option for the visitor's own words: `name` is their field's, `field` its label (`label` by default), and
   * `words` any already there.
   */
  other?: { label: string; name: string; field?: string; words?: string };
  /** More for the own-words field: its value and onChange when the page holds them, its length, its error. */
  otherInput?: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">;
  /** The option picked to begin with, when the picker keeps the answer itself. */
  defaultValue?: string;
  /** The option picked now, when the page keeps the answer. */
  value?: string;
  /** Hears the radios' own change: an option chosen, by any means. */
  onChange?: (value: string) => void;
  /** Hears an option picked outright: by its letter or number, or a click. */
  onPick?: (value: string) => void;
  /** Hears Enter. Without it, Enter is the browser's, as in any form. */
  onEnter?: () => void;
  /** A form isn't sent without an answer. */
  required?: boolean;
  /** The id of anything else that describes the question, such as its error. */
  describedBy?: string;
  /** How to answer, under the options; null or false draws none, as in a form without JavaScript. */
  hint?: ReactNode;
  className?: string;
};

/**
 * A question as Claude Code asks one: the question, then options A, B, C, with ❯ at the one in hand. The options are
 * real radios, so arrows move between them and a form sends the answer, all without JavaScript; a letter or a number
 * picks an option too (attachChoice, from @tasos/behaviour). `other` adds a last option that takes the visitor's own
 * words: choosing it, and clicking or typing into its field, are the same thing; tabbing through the field leaves the
 * answer as it is.
 */
export function QuestionPicker({
  name,
  question,
  options,
  other,
  otherInput,
  defaultValue,
  value,
  onChange,
  onPick,
  onEnter,
  required,
  describedBy,
  hint = "Pick with ↑ ↓ or a letter, then Enter.",
  className,
}: QuestionPickerProps) {
  const id = useId();
  const root = useRef<HTMLFieldSetElement>(null);
  // What the picker tells, read as each key or click comes: the latest props, attached once.
  const on = useRef<ChoiceListeners>({}).current;
  on.pick = onPick;
  on.enter = onEnter;
  useEffect(() => attachChoice(root.current!, on), [on]);

  const all = other ? [...options, { value: "other", label: other.label }] : options;
  const hintId = hint ? `${id}-hint` : "";
  const described = [hintId, describedBy].filter(Boolean).join(" ") || undefined;

  return (
    <fieldset className={cx(s.picker, className)} ref={root} data-part="question-picker" aria-describedby={described}>
      <legend className={s.question} data-part="question-picker-question">
        {question}
      </legend>
      <ul className={s.options} data-part="question-picker-options">
        {all.map((o, i) => (
          <li key={o.value}>
            <div className={s.option} data-part="question-picker-option">
              <label className={s.label}>
                <input
                  type="radio"
                  name={name}
                  value={o.value}
                  required={required}
                  {...(value === undefined
                    ? { defaultChecked: defaultValue === o.value }
                    : { checked: value === o.value })}
                  onChange={(e) => e.target.checked && onChange?.(o.value)}
                />
                <span className={s.key} data-part="question-picker-key" aria-hidden="true">
                  {letter(i)}.
                </span>
                <span>{o.label}</span>
              </label>
              {other && o.value === "other" ? (
                <span className={s.other} data-part="question-picker-other">
                  <TextField
                    name={other.name}
                    aria-label={other.field ?? other.label}
                    autoComplete="off"
                    defaultValue={other.words}
                    {...otherInput}
                  />
                </span>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {hint ? (
        <p className={s.hint} id={hintId} data-part="question-picker-hint">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}
