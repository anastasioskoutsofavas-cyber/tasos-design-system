import { Show } from "@builder.io/mitosis";

export type LinkProps = {
  /** Where it goes. */
  href?: string;
  /** An <a>, or a <button> that looks the same, for what acts rather than goes. */
  tag?: "a" | "button";
  /** Any more attributes, and listeners by their names in HTML (onclick). */
  attributes?: Record<string, unknown>;
  className?: string;
  /** Its words. */
  children?: unknown;
};

/**
 * A link in the colour of the text around it. Under the pointer or from the keyboard it takes the action colour and
 * drops its underline; from the keyboard it also shows the ring.
 */
export default function TdsLink(props: LinkProps) {
  return (
    <Show
      when={props.tag === "button"}
      else={
        <a
          {...props.attributes}
          class={props.className ? `tds-link ${props.className}` : "tds-link"}
          href={props.href}
          data-part="link"
        >
          {props.children}
        </a>
      }
    >
      <button
        type="button"
        {...props.attributes}
        class={props.className ? `tds-link ${props.className}` : "tds-link"}
        data-part="link"
      >
        {props.children}
      </button>
    </Show>
  );
}
