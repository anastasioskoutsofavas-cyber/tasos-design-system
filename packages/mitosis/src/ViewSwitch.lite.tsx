import { For } from "@builder.io/mitosis";

/** One of a switch's views: its value, told to the page, and its label, shown. */
export type View = { value: string; label: string };

export type ViewSwitchProps = {
  views: readonly View[];
  /** The view shown: the switch keeps none of its own, so the page passes the one it shows. */
  value: string;
  /** Called with a view's value when it is clicked (or pressed with Space or Enter). */
  onChange?: (value: string) => void;
  /** The group's name, as screen readers hear it. */
  label?: string;
  className?: string;
};

/**
 * Ways to see the same things (a list, cards), as buttons in a group: the view shown is pressed, in the ink and
 * underlined; the others are in the grey. Under the pointer, a view takes the action colour. Where it sits is the
 * caller's.
 */
export default function TdsViewSwitch(props: ViewSwitchProps) {
  return (
    <div
      role="group"
      aria-label={props.label || "View"}
      class={props.className ? `tds-view-switch ${props.className}` : "tds-view-switch"}
      data-part="view-switch"
    >
      <For each={props.views}>
        {(view) => (
          <button
            key={view.value}
            type="button"
            aria-pressed={view.value === props.value ? "true" : "false"}
            data-view={view.value}
            class="tds-view-switch-view"
            data-part="view-switch-view"
            onClick={() => props.onChange?.(view.value)}
          >
            {view.label}
          </button>
        )}
      </For>
    </div>
  );
}
