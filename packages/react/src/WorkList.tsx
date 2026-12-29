import type { WorkType } from "@tasos/tokens";
import type { ComponentProps, ElementType, ReactNode } from "react";
import { cx } from "./cx.js";
import { WorkItem } from "./WorkItem.js";
import s from "./WorkList.module.css";

/** One piece of work in the list: what the work item draws, and a key of its own. */
export type WorkListItem = {
  key: string;
  /** Its name, which links to it. */
  name: ReactNode;
  /** Where its name leads. */
  href: string;
  /** Its two letters on a card. */
  symbol: string;
  /** Its kinds of work: the first colours the symbol. */
  types: readonly WorkType[];
  /** What was done, after the types on a row. */
  did?: ReactNode;
};

export type WorkListProps<C extends ElementType = "a"> = {
  /** The pieces of work, in order: each what a WorkItem takes, and a key of its own. */
  items: readonly WorkListItem[];
  /** The first item's number, for a list that goes on from another. */
  start?: number;
  /** Draws each name's link: an <a>, or a router's link that draws a plain anchor, handed to every work item. */
  link?: C;
  className?: string;
} & Omit<ComponentProps<"ul">, "children" | "className" | "role">;

/**
 * A list of work, each piece a work item numbered in the gutter: as rows, a line of output each, or, inside a page
 * showing cards (`data-work-view="cards"` round it), as cards, as many to a row as the page gives (`--cards-columns`),
 * a periodic table of projects. Which view shows is the page's to say, before anything runs, so the list keeps none.
 */
export function WorkList<C extends ElementType = "a">({ items, start = 1, link, className, ...rest }: WorkListProps<C>) {
  return (
    <ul {...rest} role="list" className={cx(s.list, className)} data-part="work-list">
      {items.map((item, i) => (
        <WorkItem
          key={item.key}
          number={start + i}
          symbol={item.symbol}
          href={item.href}
          types={item.types}
          did={item.did}
          link={link}
        >
          {item.name}
        </WorkItem>
      ))}
    </ul>
  );
}
