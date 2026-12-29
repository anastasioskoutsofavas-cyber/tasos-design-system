import type { DiagramFill } from "@tasos/tokens";
import { cx } from "./cx.js";
import s from "./Legend.module.css";

/**
 * One mark of a key and its words: a box's fill, a line (the flow's arrow, a record's dashed line, or both ways), or
 * a tag, whose word is read with the words.
 */
export type LegendItem =
  | { mark: DiagramFill | "flow" | "logged" | "both"; text: string }
  | { mark: "tag"; tag: string; text: string };

export type LegendProps = {
  /** The marks to explain, each with its words: a fill, an arrow, or a tag and its name. */
  items: readonly LegendItem[];
  /** The list's name, as screen readers hear it. */
  label?: string;
  className?: string;
};

function Mark({ item }: { item: LegendItem }) {
  if (item.mark === "tag") {
    return (
      <span className={s.tag} data-part="legend-tag">
        {item.tag}
      </span>
    );
  }
  if (item.mark === "flow" || item.mark === "logged" || item.mark === "both") {
    const both = item.mark === "both";
    return (
      <svg
        viewBox="0 0 28 8"
        className={s.line}
        data-part="legend-line"
        data-join={item.mark === "logged" ? "logged" : "flow"}
        aria-hidden="true"
        focusable="false"
      >
        <path className={s.shaft} d={both ? "M8 4H20" : "M0 4H20"} />
        <path className={s.head} d="M28 4L20 0.5L20 7.5Z" />
        {both && <path className={s.head} d="M0 4L8 0.5L8 7.5Z" />}
      </svg>
    );
  }
  return <span className={s.swatch} data-part="legend-swatch" data-fill={item.mark} aria-hidden="true" />;
}

/**
 * The key under a diagram: each mark the diagram draws, then its words. Screen readers hear the words only, a tag's
 * word with them. Where the diagram isn't drawn, hiding the key is the caller's.
 */
export function Legend({ items, label = "Key", className }: LegendProps) {
  return (
    <ul role="list" aria-label={label} className={cx(s.legend, className)} data-part="legend">
      {items.map((item, i) => (
        <li key={`${i}-${item.text}`} className={s.item} data-part="legend-item">
          <Mark item={item} />
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}
