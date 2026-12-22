import { For, Show, useStore } from "@builder.io/mitosis";
import { toneVar } from "@tasos/tokens";
import type { Tone } from "@tasos/tokens";
import TdsLink from "./Link.lite";

/**
 * One item of a status line: its words, its colour (the grey by default), and where it goes, if it links, or what it
 * does, if it acts: `action` names it, and the line tells `onAction`.
 */
export type StatusItem = { text: string; tone?: Tone; href?: string; external?: boolean; action?: string };

export type StatusLineProps = {
  items: readonly StatusItem[];
  /** What screen readers call the list. */
  label: string;
  /** Told the name of an item's action when the item is clicked, or pressed from the keyboard. */
  onAction?: (action: string, event: Event) => void;
  className?: string;
};

/**
 * The status line under Claude Code's input: items in their colours, apart by a grey dot that screen readers skip. An item
 * that links is the Link atom; an external one opens in a new tab, safely. An item that acts is the Link atom drawn as a
 * button, with its action's name in `data-action`.
 */
export default function TdsStatusLine(props: StatusLineProps) {
  const state = useStore({
    act(action: string | undefined, event: Event) {
      if (action) props.onAction?.(action, event);
    },
  });

  return (
    <ul class={props.className ? `tds-status-line ${props.className}` : "tds-status-line"} data-part="status-line" aria-label={props.label}>
      <For each={props.items}>
        {(item, i) => (
          <li key={`${i}-${item.text}`} style={{ "--tone": item.tone ? toneVar(item.tone) : "inherit" }}>
            <Show when={item.action}>
              <button
                type="button"
                class="tds-link"
                data-part="link"
                data-action={item.action}
                onClick={(event) => state.act(item.action, event)}
              >
                {item.text}
              </button>
            </Show>
            <Show when={!item.action && item.href}>
              <TdsLink
                href={item.href}
                attributes={item.external ? { target: "_blank", rel: "noopener noreferrer" } : undefined}
              >
                {item.text}
              </TdsLink>
            </Show>
            <Show when={!item.action && !item.href}>{item.text}</Show>
          </li>
        )}
      </For>
    </ul>
  );
}
