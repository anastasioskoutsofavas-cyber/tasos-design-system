import type { WorkType } from "@tasos/tokens";
import { Fragment, type CSSProperties, type ElementType, type ReactNode } from "react";
import { cx } from "./cx.js";
import s from "./WorkItem.module.css";

export type WorkItemProps<C extends ElementType = "a"> = {
  /** Its place in the list, drawn for the eye: a screen reader hears the list's own count. */
  number: number;
  /** Its two letters on a card, in its first type's colour, as an element's on the periodic table. */
  symbol: string;
  /** Where its name leads. */
  href: string;
  /** Its kinds of work: each written out in its colour; the first colours the symbol. */
  types: readonly WorkType[];
  /** What was done, after the types: a row shows it, a card has no room for it. */
  did?: ReactNode;
  /**
   * Draws the name's link: an <a>, or a router's link that draws a plain anchor, which gets the href, the class, the
   * data-part and the name.
   */
  link?: C;
  className?: string;
  /** What its own element is told in its style: a work table says here where the card lies. */
  style?: CSSProperties;
  /** Its name. */
  children: ReactNode;
};

/**
 * One piece of work in a list, as a line of output: its number in the gutter, its name, which links to it, then its
 * types, each in its colour and written out, and what was done. Inside a page showing cards (`data-work-view="cards"`
 * round it), the same item is a square card, as an element on the periodic table: its number in the corner, its
 * symbol, its name and its types, and the whole card opens it. A name already visited is drawn in the grey. The list
 * round the items is the caller's.
 */
export function WorkItem<C extends ElementType = "a">({
  number,
  symbol,
  href,
  types,
  did,
  link,
  className,
  style,
  children,
}: WorkItemProps<C>) {
  const Name: ElementType = link ?? "a";
  return (
    <li className={cx(s.item, className)} style={style} data-part="work-item" data-kind={types[0]}>
      <span className={s.number} data-part="work-item-number" aria-hidden="true">
        {number}
      </span>
      <span className={s.symbol} data-part="work-item-symbol" aria-hidden="true">
        {symbol}
      </span>
      <Name className={s.name} data-part="work-item-name" href={href}>
        {children}
      </Name>
      <p className={s.tags} data-part="work-item-tags">
        {/* A real space after each type, so a phone's line can break between them. */}
        {types.map((type) => (
          <Fragment key={type}>
            <span className={s.type} data-type={type}>
              {type}
            </span>{" "}
          </Fragment>
        ))}
        {did !== undefined && (
          <span className={s.did} data-part="work-item-did">
            {did}
          </span>
        )}
      </p>
    </li>
  );
}
