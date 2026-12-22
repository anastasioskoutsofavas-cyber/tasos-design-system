import { For, Show } from "@builder.io/mitosis";
import type { DiagramFill } from "@tasos/tokens";

/** One mark of a key and its words; a tag's mark names the tag. */
export type LegendItem = { mark: DiagramFill | "flow" | "logged" | "both" | "tag"; tag?: string; text: string };

export type LegendProps = {
  items: readonly LegendItem[];
  /** The list's name, as screen readers hear it. */
  label?: string;
  className?: string;
};

/**
 * The key under a diagram: each mark the diagram draws, then its words. A fill's mark is a small box in that fill; a
 * line's, a short line with its head, dashed for a record, or headed both ways; a tag's, a title bar's three grey lights,
 * then the tag's word. Screen readers hear the words only, a tag's word with them.
 */
export default function TdsLegend(props: LegendProps) {
  return (
    <ul role="list" aria-label={props.label || "Key"} class={props.className ? `tds-legend ${props.className}` : "tds-legend"} data-part="legend">
      <For each={props.items}>
        {(item, i) => (
          <li key={`${i}-${item.text}`} class="tds-legend-item" data-part="legend-item">
            <Show when={item.mark === "tag"}>
              <span class="tds-legend-tag" data-part="legend-tag">
                {item.tag}
              </span>
            </Show>
            <Show when={item.mark === "flow" || item.mark === "logged" || item.mark === "both"}>
              <svg
                viewBox="0 0 28 8"
                class="tds-legend-line"
                data-part="legend-line"
                data-join={item.mark === "logged" ? "logged" : "flow"}
                aria-hidden="true"
                focusable="false"
              >
                <path class="tds-legend-shaft" d={item.mark === "both" ? "M8 4H20" : "M0 4H20"} />
                <path class="tds-legend-head" d="M28 4L20 0.5L20 7.5Z" />
                <Show when={item.mark === "both"}>
                  <path class="tds-legend-head" d="M0 4L8 0.5L8 7.5Z" />
                </Show>
              </svg>
            </Show>
            <Show when={item.mark !== "tag" && item.mark !== "flow" && item.mark !== "logged" && item.mark !== "both"}>
              <span class="tds-legend-swatch" data-part="legend-swatch" data-fill={item.mark} aria-hidden="true"></span>
            </Show>
            <span>{item.text}</span>
          </li>
        )}
      </For>
    </ul>
  );
}
