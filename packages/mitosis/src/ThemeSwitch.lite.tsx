import { onMount, onUnMount, useRef, useStore } from "@builder.io/mitosis";
import { attachThemeSwitch } from "@tasos/behaviour";

export type ThemeSwitchProps = {
  /** What a screen reader calls the switch. */
  label?: string;
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
};

/**
 * Dark mode's switch: a moon, outlined while the page is light and filled while it is dark. Its look follows the page's
 * data-theme in CSS, so it is right from the first paint; its aria-checked follows once the page runs.
 */
export default function TdsThemeSwitch(props: ThemeSwitchProps) {
  const moon = useRef<HTMLButtonElement>(null);
  const state = useStore({ detach: null as null | (() => void) });
  onMount(() => {
    state.detach = attachThemeSwitch(moon);
  });
  onUnMount(() => {
    state.detach?.();
  });
  return (
    <button
      {...props.attributes}
      ref={moon}
      type="button"
      role="switch"
      aria-checked="false"
      aria-label={props.label || "Dark mode"}
      class={props.className ? `tds-switch ${props.className}` : "tds-switch"}
      data-part="theme-switch"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6Z" />
      </svg>
    </button>
  );
}
