import { Show, Slot } from "@builder.io/mitosis";
import TdsLights from "./Lights.lite";

export type TitleBarProps = {
  /** The title's element: a <span>, or a heading where the title names what the window holds. */
  tag?: "span" | "h2" | "h3" | "h4";
  className?: string;
  /** The title. What follows it, such as a menu, goes in the `end` slot. */
  children?: unknown;
};

/**
 * A window's title bar, as macOS draws one: the three lights, then the title in the middle of the bar, in the grey. The
 * title keeps clear of the bar's ends by its room (`--title-room`, 5rem unless the caller sets it), and gives way with an
 * ellipsis when it can't fit.
 */
export default function TdsTitleBar(props: TitleBarProps) {
  return (
    <div class={props.className ? `tds-title-bar ${props.className}` : "tds-title-bar"} data-part="title-bar">
      <TdsLights />
      <Show when={props.tag === "h2"}>
        <h2 class="tds-title-bar-title" data-part="title-bar-title">
          {props.children}
        </h2>
      </Show>
      <Show when={props.tag === "h3"}>
        <h3 class="tds-title-bar-title" data-part="title-bar-title">
          {props.children}
        </h3>
      </Show>
      <Show when={props.tag === "h4"}>
        <h4 class="tds-title-bar-title" data-part="title-bar-title">
          {props.children}
        </h4>
      </Show>
      <Show when={!props.tag || props.tag === "span"}>
        <span class="tds-title-bar-title" data-part="title-bar-title">
          {props.children}
        </span>
      </Show>
      <Slot name="end" />
    </div>
  );
}
