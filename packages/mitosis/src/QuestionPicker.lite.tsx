import { For, Show, Slot, onMount, onUnMount, onUpdate, useDefaultProps, useRef, useStore } from "@builder.io/mitosis";
import { attachChoice, letter } from "@tasos/behaviour";
import TdsTextField from "./TextField.lite";

export type QuestionOption = { value: string; label: string };

export type QuestionPickerProps = {
  /** The radios' name: what a form sends the answer as. Two pickers on a page need two names. */
  name: string;
  /** The question, in words; or fill the `question` slot. */
  question?: string;
  options: readonly QuestionOption[];
  /**
   * A last option for the visitor's own words: `name` is their field's, `field` its label (`label` by default), and
   * `words` any already there.
   */
  other?: { label: string; name: string; field?: string; words?: string };
  /** The option picked when the picker is first drawn. */
  value?: string;
  /** Hears the radios' own change: an option chosen, by any means. */
  onChange?: (value: string) => void;
  /** Hears an option picked outright: by its letter or number, or a click. */
  onPick?: (value: string) => void;
  /** Hears Enter. Without it, Enter is the browser's, as in any form. */
  onEnter?: () => void;
  required?: boolean;
  /** The id of anything else that describes the question, such as its error. */
  describedBy?: string;
  /** How to answer, under the options, in place of the usual words; false draws none, as in a form without JavaScript. */
  hint?: string | false | null;
  /** The hint's id, if the page needs its own; made from `name` unless given. */
  hintId?: string;
  className?: string;
};

// Written out for Vue, which takes a setting that may be false, and isn't given, for false.
useDefaultProps<QuestionPickerProps>({ hint: "Pick with ↑ ↓ or a letter, then Enter." });

/**
 * A question as Claude Code asks one: the question, then options A, B, C, with ❯ at the one in hand. The options are
 * real radios, so arrows move between them and a form sends the answer, all without JavaScript; a letter or a number
 * picks an option too. `other` adds a last option that takes the visitor's own words: choosing it, and clicking or
 * typing into its field, are the same thing; tabbing through the field leaves the answer as it is.
 */
export default function TdsQuestionPicker(props: QuestionPickerProps) {
  const root = useRef<HTMLFieldSetElement>(null);
  const state = useStore({
    /** An id has no spaces, or `aria-describedby` reads it as two; two names that differ stay different. */
    get hintIs() {
      return props.hintId || `tds-hint-${`${props.name}`.replace(/[\s%]/g, (c) => `%${c.charCodeAt(0).toString(16)};`)}`;
    },
    detach: null as null | (() => void),
    attached: false,
    /** Hears the picker's keys and clicks; Enter only while the page listens for it. */
    attach() {
      if (!state.attached) return;
      state.detach?.();
      state.detach = attachChoice(root, {
        pick: (value: string) => props.onPick?.(value),
        enter: props.onEnter ? () => props.onEnter?.() : undefined,
      });
    },
    changed(value: string) {
      props.onChange?.(value);
    },
  });
  onMount(() => {
    state.attached = true;
    state.attach();
  });
  onUpdate(() => {
    state.attach();
  }, [Boolean(props.onEnter)]);
  onUnMount(() => {
    state.attached = false;
    state.detach?.();
  });
  return (
    <fieldset
      ref={root}
      class={props.className ? `tds-question-picker ${props.className}` : "tds-question-picker"}
      data-part="question-picker"
      aria-describedby={
        [props.hint ? state.hintIs : "", props.describedBy || ""].join(" ").trim() || undefined
      }
    >
      <legend class="tds-question-picker-question" data-part="question-picker-question">
        {props.question}
        <Slot name="question" />
      </legend>
      <ul class="tds-question-picker-options" data-part="question-picker-options">
        <For each={props.options.concat(props.other ? [{ value: "other", label: props.other.label }] : [])}>
          {(option, i) => (
            <li key={option.value}>
              <div class="tds-question-picker-option" data-part="question-picker-option">
                <label class="tds-question-picker-label">
                  <input
                    type="radio"
                    name={props.name}
                    value={option.value}
                    required={props.required ? true : undefined}
                    checked={props.value === option.value ? true : undefined}
                    onChange={() => state.changed(option.value)}
                  />
                  <span class="tds-question-picker-key" data-part="question-picker-key" aria-hidden="true">
                    {letter(i) + "."}
                  </span>
                  <span>{option.label}</span>
                </label>
                <Show when={props.other && option.value === "other"}>
                  <span class="tds-question-picker-other" data-part="question-picker-other">
                    <TdsTextField
                      attributes={{
                        name: props.other?.name,
                        "aria-label": props.other?.field || props.other?.label,
                        autocomplete: "off",
                      }}
                      value={props.other?.words}
                    />
                  </span>
                </Show>
              </div>
            </li>
          )}
        </For>
      </ul>
      <Show when={props.hint}>
        <p class="tds-question-picker-hint" id={state.hintIs} data-part="question-picker-hint">
          {props.hint}
        </p>
      </Show>
    </fieldset>
  );
}
