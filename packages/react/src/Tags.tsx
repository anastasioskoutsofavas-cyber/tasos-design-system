import { cx } from "./cx.js";
import s from "./Tags.module.css";

export type TagsProps = {
  /** Where a step happens: a tool's name per tag. */
  items: readonly string[];
  className?: string;
};

/** Where a step happens, as tags in a row: small capitals in a light outline. */
export function Tags({ items, className }: TagsProps) {
  return (
    <ul role="list" className={cx(s.tags, className)} data-part="tags">
      {items.map((item, i) => (
        <li key={`${i}-${item}`} className={s.tag} data-part="tags-item">
          {item}
        </li>
      ))}
    </ul>
  );
}
